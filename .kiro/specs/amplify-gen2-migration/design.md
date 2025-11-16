# Design Document

## Overview

This design document outlines the migration of the WireGuard VPN service from AWS CDK to AWS Amplify Gen 2. The migration restructures the application as a monorepo with an Amplify-powered backend and a hosted frontend, leveraging Amplify's native capabilities for authentication, API management, and hosting while preserving the existing EC2-based VPN infrastructure.

The design follows Amplify Gen 2's code-first approach, defining all infrastructure in TypeScript within the `amplify/` directory. Custom CDK resources are integrated where Amplify's native features don't cover specific requirements (VPC, EC2, Launch Templates).

## Architecture

### High-Level Architecture

```
                    ┌──────────────────┐
                    │  Frontend App    │
                    │  (Amplify        │
                    │   Hosting)       │
                    └────────┬─────────┘
                             │
                             │ HTTPS API Calls
                             │ (Authenticated)
                             ▼
┌─────────────────────────────────────────────────────────────┐
│                     Amplify Gen 2 Backend                    │
│                                                              │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐     │
│  │ Amplify Auth │  │ Amplify Data │  │   Amplify    │     │
│  │   (Cognito)  │  │  (AppSync +  │  │   Function   │     │
│  │              │  │   Resolvers) │  │   (Lambda)   │     │
│  └──────┬───────┘  └──────┬───────┘  └──────┬───────┘     │
│         │                  │                  │              │
│         └──────────────────┼──────────────────┘              │
│                            │                                 │
│  ┌─────────────────────────┴──────────────────────────┐    │
│  │         Custom CDK Stack (addCustomStack)          │    │
│  │                                                     │    │
│  │  • VPC with public subnets                         │    │
│  │  • Security Group (UDP 51820)                      │    │
│  │  • EC2 Launch Template                             │    │
│  │  • SSM Parameter for peer config                   │    │
│  │  • IAM roles and policies                          │    │
│  └─────────────────────────────────────────────────────┘    │
└──────────────────────────┬──────────────────────────────────┘
                           │
                           │ EC2 API Calls
                           │ (Lambda manages lifecycle)
                           ▼
                 ┌──────────────────┐
                 │  WireGuard EC2   │
                 │    Instance      │
                 │  (On-Demand)     │
                 └──────────────────┘
                           │
                           │ VPN Connection
                           │ (UDP 51820)
                           ▼
                 ┌──────────────────┐
                 │  End User VPN    │
                 │     Client       │
                 │  (WireGuard)     │
                 └──────────────────┘
```

### Monorepo Structure

```
vpn-service/
├── amplify/
│   ├── auth/
│   │   └── resource.ts          # Amplify Auth configuration
│   ├── data/
│   │   └── resource.ts          # Amplify Data (AppSync API) configuration
│   ├── functions/
│   │   └── instance-manager/
│   │       ├── handler.ts       # Lambda function code
│   │       └── resource.ts      # Function configuration
│   ├── backend.ts               # Main backend definition
│   └── custom-resources/
│       └── vpn-infrastructure.ts # Custom CDK stack for VPC, EC2, etc.
├── frontend/
│   ├── src/
│   │   ├── main.ts              # Application entry point
│   │   ├── auth.ts              # Amplify Auth integration
│   │   ├── api.ts               # API client
│   │   └── components/
│   │       ├── ControlPanel.ts
│   │       ├── ConfigDisplay.ts
│   │       └── ActivityLog.ts
│   ├── index.html
│   ├── styles.css
│   └── vite.config.ts           # Build configuration
├── package.json
├── tsconfig.json
└── amplify.yml                  # Amplify Hosting build spec
```

## Components and Interfaces

### 1. Amplify Auth Resource

**Purpose:** Manages user authentication using Cognito User Pool

**Configuration:**
- Email-based login
- OAuth 2.0 flows (implicit grant for web)
- Callback URLs for local development and production
- Password policy and MFA settings

**File:** `amplify/auth/resource.ts`

```typescript
import { defineAuth } from '@aws-amplify/backend';

export const auth = defineAuth({
  loginWith: {
    email: true,
  },
  userAttributes: {
    email: {
      required: true,
      mutable: true,
    },
  },
});
```

### 2. Amplify Data Resource (AppSync API)

**Purpose:** Provides GraphQL API with custom queries for VPN control operations

**Schema:**
```graphql
type Query {
  startInstance: InstanceResponse @function(name: "instance-manager")
  stopInstance: InstanceResponse @function(name: "instance-manager")
  getConfig: ConfigResponse @function(name: "instance-manager")
}

type InstanceResponse {
  message: String!
  instanceId: String
  state: String
}

type ConfigResponse {
  parameterName: String!
  peerConfig: String
  instanceName: String
  message: String
}
```

**Authorization:** Cognito User Pool (authenticated users only)

**File:** `amplify/data/resource.ts`

**Alternative Approach:** If AppSync adds complexity, use Amplify's REST API support or API Gateway integration through custom resources.

### 3. Instance Manager Function

**Purpose:** Lambda function that handles EC2 instance lifecycle and configuration retrieval

**Handler Operations:**
- `startInstance`: Launch new or start existing WireGuard instance
- `stopInstance`: Terminate running instance and reset config
- `getConfig`: Retrieve peer configuration from SSM

**Environment Variables:**
- `LAUNCH_TEMPLATE_ID`: EC2 launch template ID
- `PARAMETER_NAME`: SSM parameter path for peer config
- `INSTANCE_TAG_KEY`: Tag key for managed instances
- `INSTANCE_TAG_VALUE`: Tag value for managed instances
- `INSTANCE_NAME`: Name tag for EC2 instance

**IAM Permissions:**
- EC2: RunInstances, StartInstances, TerminateInstances, DescribeInstances, CreateTags
- SSM: GetParameter, PutParameter
- IAM: PassRole (for instance profile)

**File:** `amplify/functions/instance-manager/handler.ts`

**Integration:** Function is connected to Amplify Data resolvers or invoked directly via API Gateway

### 4. Custom VPN Infrastructure Stack

**Purpose:** Defines EC2, VPC, and networking resources not natively supported by Amplify

**Resources:**
- VPC with 2 public subnets across AZs
- Internet Gateway
- Security Group (inbound UDP 51820)
- EC2 Launch Template with:
  - Amazon Linux 2023 AMI
  - t3.small instance type
  - User data script for Docker and WireGuard setup
  - IAM instance profile
- SSM Parameter for peer configuration
- IAM roles and policies

**File:** `amplify/custom-resources/vpn-infrastructure.ts`

**Integration:** Added to Amplify backend using `backend.addCustomStack()`

**Outputs:** Exposes launch template ID, parameter name, and other values to Lambda function via environment variables

### 5. Frontend Application

**Purpose:** Web interface for VPN control operations

**Key Features:**
- Amplify Auth UI integration for sign-in/sign-out
- API client using Amplify JavaScript library
- Control buttons for start, stop, and config operations
- QR code display for peer configuration
- Activity log for operation history
- Local storage for settings persistence

**Technology Stack:**
- Vite for build tooling
- TypeScript
- Amplify JavaScript libraries (auth, api)
- Vanilla JS/TS (no framework) or React (optional)

**Files:**
- `frontend/src/main.ts`: Application initialization
- `frontend/src/auth.ts`: Authentication logic
- `frontend/src/api.ts`: API client wrapper
- `frontend/src/components/`: UI components

**Hosting:** Amplify Hosting with automatic builds from Git repository

## Data Models

### Instance State Model

```typescript
interface InstanceResponse {
  message: string;
  instanceId?: string;
  state?: 'pending' | 'running' | 'stopping' | 'stopped' | 'shutting-down' | 'terminated';
}
```

### Configuration Model

```typescript
interface ConfigResponse {
  parameterName: string;
  peerConfig?: string;  // Base64-encoded PNG QR code
  instanceName: string;
  message?: string;
}
```

### WireGuard Environment Configuration

```typescript
interface WireGuardConfig {
  PUID: string;
  PGID: string;
  TZ: string;
  PEERS: string;
  PEERDNS: string;
  ALLOWEDIPS: string;
  INTERNAL_SUBNET: string;
}
```

## Error Handling

### Authentication Errors

**Scenario:** User not authenticated or token expired
- **Frontend:** Redirect to sign-in page
- **API:** Return 401 Unauthorized
- **User Action:** Re-authenticate through Cognito

### EC2 Operation Errors

**Scenario:** Insufficient permissions or quota limits
- **Lambda:** Log error details to CloudWatch
- **Response:** Return 500 with error message
- **User Action:** Check IAM permissions and service quotas

### Configuration Not Available

**Scenario:** Peer config not yet generated
- **Lambda:** Return 200 with pending message
- **Frontend:** Display "Configuration pending" message
- **User Action:** Wait and retry after instance initialization

### Network Errors

**Scenario:** API request fails due to network issues
- **Frontend:** Display error message in activity log
- **Retry:** Implement exponential backoff for retries
- **User Action:** Check network connection and retry

### Instance Already Running

**Scenario:** Start requested when instance already running
- **Lambda:** Return current instance state
- **Frontend:** Display informative message
- **User Action:** No action needed

## Testing Strategy

### Unit Tests

**Lambda Function Tests:**
- Mock AWS SDK clients (EC2Client, SSMClient)
- Test each operation (start, stop, config) independently
- Verify correct API calls and error handling
- Test edge cases (no instance, already running, etc.)

**Frontend Tests:**
- Test authentication flows
- Test API client methods
- Test component rendering and interactions
- Mock Amplify libraries

**Tools:** Jest, AWS SDK mocks

### Integration Tests

**Backend Integration:**
- Deploy to test environment
- Test authenticated API calls
- Verify EC2 instance lifecycle
- Verify SSM parameter operations
- Test IAM permissions

**Frontend Integration:**
- Test against deployed backend
- Verify authentication flow end-to-end
- Test all control operations
- Verify QR code display

**Tools:** Amplify sandbox, manual testing

### End-to-End Tests

**Complete Flow:**
1. User signs in through Amplify Auth
2. User starts VPN instance
3. Wait for instance to initialize
4. User retrieves peer configuration
5. Verify QR code is displayed
6. User stops instance
7. Verify instance is terminated

**Tools:** Playwright or Cypress for browser automation

### Migration Validation

**Comparison Testing:**
- Deploy both CDK and Amplify versions
- Compare API responses
- Verify identical EC2 configurations
- Test authentication with both systems
- Validate frontend works with both backends

**Rollback Testing:**
- Test switching back to CDK stack
- Verify data persistence
- Document rollback procedures

## Migration Strategy

### Phase 1: Setup Monorepo Structure

1. Create `amplify/` directory structure
2. Move frontend to `frontend/` directory
3. Update package.json with Amplify dependencies
4. Configure TypeScript for monorepo
5. Initialize Amplify project

### Phase 2: Implement Amplify Auth

1. Define auth resource in `amplify/auth/resource.ts`
2. Deploy auth resource to sandbox
3. Update frontend to use Amplify Auth
4. Test authentication flows
5. Validate against existing Cognito setup

### Phase 3: Migrate Lambda Function

1. Create `amplify/functions/instance-manager/`
2. Port existing Lambda code to new structure
3. Configure environment variables
4. Define IAM permissions
5. Test function in isolation

### Phase 4: Create Custom Infrastructure Stack

1. Create `amplify/custom-resources/vpn-infrastructure.ts`
2. Port VPC, security group, and launch template from CDK
3. Integrate with Amplify backend using `addCustomStack`
4. Connect outputs to Lambda function
5. Deploy and validate infrastructure

### Phase 5: Implement API Layer

1. Define Amplify Data resource with custom queries
2. Connect resolvers to instance-manager function
3. Configure authorization rules
4. Test API endpoints
5. Update frontend to use new API

### Phase 6: Setup Amplify Hosting

1. Create `amplify.yml` build specification
2. Configure hosting settings
3. Connect Git repository
4. Deploy frontend
5. Test hosted application

### Phase 7: Validation and Cutover

1. Run complete test suite
2. Compare with CDK implementation
3. Update documentation
4. Remove CDK stack
5. Clean up old resources

## Security Considerations

### Authentication

- Use Amplify Auth with Cognito User Pool
- Enforce strong password policies
- Consider enabling MFA for production
- Use short-lived JWT tokens
- Implement token refresh logic

### API Authorization

- All API endpoints require authentication
- Use Cognito User Pool authorizer
- Validate JWT tokens on every request
- Implement rate limiting if needed

### EC2 Security

- Security group restricts access to UDP 51820 only
- Consider IP whitelisting for production
- Use encrypted EBS volumes
- Enable VPC Flow Logs for monitoring
- Use Systems Manager Session Manager instead of SSH

### Secrets Management

- Store peer config in SSM Parameter Store with encryption
- Use IAM roles for service-to-service authentication
- Never expose AWS credentials in frontend
- Rotate Cognito client secrets if using confidential clients

### Network Security

- Use HTTPS for all API communication
- Enable CloudFront for frontend hosting
- Configure CORS appropriately
- Use VPC endpoints for AWS service communication (optional)

## Cost Optimization

### EC2 Costs

- Use t3.small (burstable) for cost efficiency
- Terminate instances when not in use (not just stop)
- Consider Spot Instances for non-critical workloads
- Monitor usage and right-size if needed

### Amplify Costs

- Amplify Hosting: Pay per build minute and data transfer
- AppSync: Pay per request and data transfer
- Lambda: Pay per invocation and duration
- Cognito: Free tier covers most development use

### Data Transfer

- Minimize data transfer by using same region
- Use CloudFront caching for static assets
- Compress API responses

## Monitoring and Observability

### CloudWatch Logs

- Lambda function logs
- AppSync query logs
- VPC Flow Logs
- EC2 instance logs (via CloudWatch agent)

### CloudWatch Metrics

- Lambda invocations, errors, duration
- AppSync request count and latency
- EC2 instance CPU, network, disk metrics
- Cognito authentication metrics

### Alarms

- Lambda error rate threshold
- EC2 instance health checks
- API Gateway 5xx errors
- Unusual authentication patterns

### Dashboards

- Create CloudWatch dashboard for key metrics
- Monitor costs in Cost Explorer
- Track API usage patterns
