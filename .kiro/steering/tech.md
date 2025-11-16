# Technology Stack

## Build System

- **Package Manager**: pnpm with workspace support
- **Monorepo Structure**: Root CDK project + frontend workspace
- **TypeScript**: Primary language for infrastructure and frontend code
- **Build Tool**: tsc for CDK, Vite for frontend

## Infrastructure

- **IaC Framework**: AWS CDK (aws-cdk-lib 2.215.0)
- **Migration Target**: AWS Amplify Gen 2 (@aws-amplify/backend)
- **Runtime**: Node.js 18+ (Lambda uses Node.js 18.x runtime)
- **AWS Services**: EC2, VPC, Lambda, API Gateway, Cognito, SSM Parameter Store
- **AWS Region**: eu-south-1

## Frontend

- **Framework**: React 18.3+ with TypeScript
- **Build Tool**: Vite 5.x
- **Styling**: Tailwind CSS with shadcn/ui components
- **State Management**: AWS Amplify SDK for auth and API calls
- **UI Components**: Custom components using class-variance-authority, lucide-react

## Testing

- **Test Framework**: Jest with ts-jest
- **Test Location**: `/test` directory
- **Test Pattern**: `**/*.test.ts`

## Common Commands

### Root Project (CDK)
```bash
pnpm build              # Compile TypeScript to JavaScript
pnpm watch              # Watch mode compilation
pnpm test               # Run Jest tests
pnpm cdk <command>      # CDK operations (synth, deploy, diff, destroy)
```

### Frontend
```bash
pnpm dev:frontend       # Start Vite dev server (port 5173)
pnpm build:frontend     # Build frontend for production
```

### Amplify Gen 2
```bash
pnpm sandbox            # Run Amplify sandbox environment
pnpm deploy             # Deploy via Amplify pipeline (main branch)
```

## Code Style

- Strict TypeScript configuration enabled
- ES2022 target for CDK, ES2020 for frontend
- NodeNext module resolution for CDK, bundler for frontend
- Path aliases: `@/*` maps to `frontend/src/*` in frontend code
