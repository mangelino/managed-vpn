# Implementation Plan

- [x] 1. Setup monorepo structure and Amplify project
  - Create new directory structure with `amplify/` and `frontend/` folders
  - Install Amplify Gen 2 dependencies (`@aws-amplify/backend`, `@aws-amplify/backend-cli`, `aws-amplify`)
  - Initialize Amplify project with `npx ampx sandbox`
  - Update package.json with Amplify-specific scripts (sandbox, deploy)
  - Configure TypeScript for monorepo with separate tsconfig files if needed
  - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5_

- [x] 2. Implement Amplify Auth resource
  - Create `amplify/auth/resource.ts` with email-based authentication configuration
  - Configure OAuth settings with callback URLs for local development (http://localhost:5173)
  - Set password policy and user attributes (email required)
  - Deploy auth resource to sandbox environment for testing
  - Verify Cognito User Pool is created with correct settings
  - _Requirements: 1.1, 1.2_

- [x] 3. Create custom VPN infrastructure stack
  - Create `amplify/custom-resources/vpn-infrastructure.ts` file
  - Port VPC configuration from existing CDK stack (2 AZs, public subnets, no NAT)
  - Port Security Group configuration (UDP 51820 inbound from anywhere)
  - Port EC2 Launch Template with Amazon Linux 2023, user data script, and IAM instance profile
  - Port SSM Parameter Store configuration for peer config storage
  - Create IAM role for EC2 instance with SSM and parameter store permissions
  - Export necessary values (launch template ID, parameter name, tags) as stack outputs
  - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 5.5_

- [x] 4. Implement Instance Manager Lambda function
- [x] 4.1 Create function structure and handler
  - Create `amplify/functions/instance-manager/` directory
  - Create `handler.ts` with operation routing logic (start, stop, config)
  - Port existing Lambda code from `lambda/control-plane/index.js` to TypeScript
  - Define TypeScript interfaces for request/response types
  - _Requirements: 2.1, 2.4, 3.1, 3.4, 4.1_

- [x] 4.2 Implement start instance operation
  - Implement `handleStart` function to check for existing instances
  - Add logic to launch new instance if none exists
  - Add logic to start stopped instance if one exists
  - Return instance ID and state in response
  - _Requirements: 2.1, 2.2, 2.3, 2.4_

- [x] 4.3 Implement stop instance operation
  - Implement `handleStop` function to locate managed instance
  - Add logic to terminate running instance
  - Reset SSM parameter to "PENDING" state on termination
  - Return instance ID and termination state
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5_

- [x] 4.4 Implement config retrieval operation
  - Implement `handleConfig` function to retrieve peer configuration from SSM
  - Add decryption logic for secure parameter
  - Return base64-encoded QR code in response
  - Handle case when configuration is not yet available
  - _Requirements: 4.1, 4.2, 4.3, 4.4_

- [x] 4.5 Configure function resource and permissions
  - Create `resource.ts` to define Amplify Function
  - Configure environment variables (launch template ID, parameter name, tags)
  - Define IAM permissions for EC2 operations (RunInstances, StartInstances, TerminateInstances, DescribeInstances, CreateTags)
  - Define IAM permissions for SSM operations (GetParameter, PutParameter)
  - Define IAM permission for PassRole to instance profile
  - _Requirements: 2.5, 5.4_

- [x] 5. Implement Amplify Data API with custom queries
  - Create `amplify/data/resource.ts` file
  - Define GraphQL schema with custom queries (startInstance, stopInstance, getConfig)
  - Define response types (InstanceResponse, ConfigResponse)
  - Configure Cognito User Pool authorization for all queries
  - Connect custom query resolvers to instance-manager Lambda function
  - Configure CORS settings for frontend access
  - _Requirements: 5.2, 5.4, 1.5_

- [x] 6. Integrate backend components in main backend definition
  - Update `amplify/backend.ts` to import auth, data, and function resources
  - Add custom VPN infrastructure stack using `backend.addCustomStack()`
  - Pass stack outputs to Lambda function environment variables
  - Configure resource dependencies (function depends on custom stack)
  - Use `backend.addOutput()` to expose API endpoint and auth config to frontend
  - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 10.5_

- [x] 7. Migrate frontend to use Amplify libraries
- [x] 7.1 Setup frontend build configuration
  - Move existing frontend files to `frontend/src/` directory
  - Create `frontend/vite.config.ts` for Vite build configuration
  - Update `frontend/index.html` to reference new source structure
  - Install frontend dependencies (vite, typescript, aws-amplify)
  - _Requirements: 6.1, 6.3, 7.2_

- [x] 7.2 Implement Amplify Auth integration
  - Create `frontend/src/auth.ts` module
  - Configure Amplify with auth resource outputs
  - Implement sign-in flow using Amplify Auth UI or custom UI
  - Implement sign-out functionality
  - Add token management and automatic refresh
  - _Requirements: 1.3, 1.4, 7.2_

- [x] 7.3 Implement API client
  - Create `frontend/src/api.ts` module
  - Configure Amplify API client with backend endpoint
  - Implement `startInstance()` method calling GraphQL query
  - Implement `stopInstance()` method calling GraphQL query
  - Implement `getConfig()` method calling GraphQL query
  - Add error handling and retry logic
  - _Requirements: 7.2, 7.3_

- [x] 7.4 Update UI components
  - Refactor `frontend/src/main.ts` to use new auth and API modules
  - Update control buttons to call new API client methods
  - Update activity log to display operation results
  - Update QR code display to render peer configuration
  - Remove old Cognito Hosted UI redirect logic (replaced by Amplify Auth)
  - _Requirements: 7.3, 7.4, 4.5_

- [ ] 8. Configure Amplify Hosting
  - Create `amplify.yml` build specification for frontend
  - Configure build commands (npm install, npm run build)
  - Configure output directory (frontend/dist)
  - Set up environment variables for build process
  - Configure custom domain if needed (optional)
  - _Requirements: 7.1, 7.5_

- [ ] 9. Deploy and test complete system
  - Deploy Amplify backend to sandbox environment (`npx ampx sandbox`)
  - Verify all resources are created (Auth, API, Lambda, VPC, EC2 template)
  - Create test user in Cognito User Pool
  - Test authentication flow from frontend
  - Test start instance operation end-to-end
  - Wait for instance initialization and peer config generation
  - Test config retrieval and QR code display
  - Test stop instance operation
  - Verify instance termination and config reset
  - _Requirements: 9.1, 9.2, 9.3, 9.4_

- [ ] 10. Production deployment and cleanup
  - Deploy to production environment (`npx ampx pipeline-deploy --branch main`)
  - Update DNS records if using custom domain
  - Create production Cognito users
  - Document deployment process and configuration
  - Remove old CDK stack after validation (`cdk destroy`)
  - Clean up old Lambda functions, API Gateway, and Cognito resources
  - Update README with new Amplify-based instructions
  - _Requirements: 9.5_
