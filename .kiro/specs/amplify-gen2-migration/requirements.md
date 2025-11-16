# Requirements Document

## Introduction

This document defines the requirements for migrating the existing WireGuard VPN service from AWS CDK to AWS Amplify Gen 2. The migration aims to leverage Amplify's native capabilities for authentication, API management, storage, and hosting while maintaining the core VPN functionality. The system will be restructured as a monorepo with a backend powered by Amplify Gen 2 and a frontend hosted on S3 via Amplify Hosting.

## Glossary

- **VPN_System**: The complete WireGuard VPN service including control plane, EC2 management, and client interface
- **Control_Plane_API**: REST API that manages VPN instance lifecycle (start, stop, config retrieval)
- **Amplify_Backend**: AWS Amplify Gen 2 backend infrastructure including authentication, API, and functions
- **Frontend_Application**: Web-based user interface for controlling the VPN service
- **WireGuard_Instance**: EC2 instance running the WireGuard VPN server in a Docker container
- **Peer_Configuration**: Client configuration data (QR code and connection details) for WireGuard clients
- **Instance_Manager**: Lambda function responsible for EC2 instance lifecycle operations
- **Configuration_Store**: SSM Parameter Store location for peer configuration data
- **User_Pool**: Cognito user pool managed by Amplify Auth for user authentication
- **Monorepo**: Single repository containing both backend (Amplify) and frontend code with shared configuration

## Requirements

### Requirement 1

**User Story:** As a VPN administrator, I want to authenticate using Amplify Auth so that I can securely access the control plane API

#### Acceptance Criteria

1. WHEN the VPN_System is deployed, THE Amplify_Backend SHALL create a Cognito User_Pool with email-based sign-in
2. THE Amplify_Backend SHALL configure OAuth flows with callback URLs for the Frontend_Application
3. THE Frontend_Application SHALL integrate with Amplify Auth library for authentication flows
4. WHEN a user completes authentication, THE Frontend_Application SHALL receive and store valid JWT tokens
5. THE Control_Plane_API SHALL validate JWT tokens from the User_Pool before processing requests

### Requirement 2

**User Story:** As a VPN administrator, I want to start a WireGuard instance through the control plane so that VPN connectivity becomes available

#### Acceptance Criteria

1. WHEN an authenticated user invokes the start endpoint, THE Instance_Manager SHALL check for existing WireGuard_Instance with management tags
2. IF no WireGuard_Instance exists, THEN THE Instance_Manager SHALL launch a new EC2 instance using the configured launch template
3. IF a stopped WireGuard_Instance exists, THEN THE Instance_Manager SHALL start the existing instance
4. WHEN launching or starting an instance, THE Instance_Manager SHALL return the instance ID and current state
5. THE Instance_Manager SHALL have IAM permissions to run, start, and describe EC2 instances

### Requirement 3

**User Story:** As a VPN administrator, I want to stop the WireGuard instance through the control plane so that I can reduce costs when VPN is not needed

#### Acceptance Criteria

1. WHEN an authenticated user invokes the stop endpoint, THE Instance_Manager SHALL locate the managed WireGuard_Instance
2. IF a running WireGuard_Instance exists, THEN THE Instance_Manager SHALL terminate the instance
3. WHEN terminating an instance, THE Instance_Manager SHALL reset the Configuration_Store to pending state
4. THE Instance_Manager SHALL return the instance ID and termination state
5. IF no managed instance exists, THEN THE Instance_Manager SHALL return an informative message

### Requirement 4

**User Story:** As a VPN user, I want to retrieve the peer configuration so that I can connect my WireGuard client to the VPN

#### Acceptance Criteria

1. WHEN an authenticated user invokes the config endpoint, THE Instance_Manager SHALL retrieve the Peer_Configuration from Configuration_Store
2. THE Instance_Manager SHALL decrypt the secure parameter containing the base64-encoded QR code
3. THE Instance_Manager SHALL return the Peer_Configuration as a JSON response
4. IF the Peer_Configuration is not available, THEN THE Instance_Manager SHALL return a pending status message
5. THE Frontend_Application SHALL display the QR code image when Peer_Configuration is available

### Requirement 5

**User Story:** As a developer, I want the backend defined using Amplify Gen 2 so that infrastructure is managed through TypeScript code

#### Acceptance Criteria

1. THE Amplify_Backend SHALL define authentication using Amplify Auth resource
2. THE Amplify_Backend SHALL define the Control_Plane_API using Amplify Data with custom queries
3. THE Amplify_Backend SHALL define Lambda functions using Amplify Function resource
4. THE Amplify_Backend SHALL configure IAM permissions for EC2 and SSM operations
5. THE Amplify_Backend SHALL maintain the existing VPC, security group, and launch template configuration

### Requirement 6

**User Story:** As a developer, I want the project structured as a monorepo so that backend and frontend code are organized and share configuration

#### Acceptance Criteria

1. THE VPN_System SHALL organize code with separate directories for amplify backend and frontend application
2. THE VPN_System SHALL use a single package.json at the root for shared dependencies
3. THE VPN_System SHALL maintain TypeScript configuration for both backend and frontend code
4. THE VPN_System SHALL provide npm scripts for building, deploying, and running both components
5. THE VPN_System SHALL use Amplify CLI for deployment and environment management

### Requirement 7

**User Story:** As a VPN user, I want to access the control interface through a hosted web application so that I can manage the VPN from any browser

#### Acceptance Criteria

1. THE Frontend_Application SHALL be hosted using Amplify Hosting with S3 and CloudFront
2. THE Frontend_Application SHALL integrate with Amplify JavaScript libraries for authentication and API calls
3. THE Frontend_Application SHALL provide UI controls for start, stop, and config operations
4. THE Frontend_Application SHALL display activity logs and peer configuration QR codes
5. WHEN deployed, THE Amplify_Backend SHALL output the hosted application URL

### Requirement 8

**User Story:** As a developer, I want to preserve existing EC2 infrastructure configuration so that VPN functionality remains unchanged

#### Acceptance Criteria

1. THE Amplify_Backend SHALL create a VPC with public subnets and no NAT gateways
2. THE Amplify_Backend SHALL configure a security group allowing UDP port 51820 from any IP
3. THE Amplify_Backend SHALL define a launch template with Amazon Linux 2023, Docker, and WireGuard configuration
4. THE Amplify_Backend SHALL configure EC2 user data to install dependencies, load kernel modules, and start the WireGuard container
5. THE Amplify_Backend SHALL configure the instance to upload Peer_Configuration to Configuration_Store on startup

### Requirement 9

**User Story:** As a developer, I want to use Amplify's native features where possible so that I reduce custom infrastructure code

#### Acceptance Criteria

1. THE Amplify_Backend SHALL use Amplify Auth instead of manually configured Cognito resources
2. THE Amplify_Backend SHALL use Amplify Data or API for REST endpoints instead of manually configured API Gateway
3. THE Amplify_Backend SHALL use Amplify Function for Lambda functions with automatic IAM role creation
4. THE Amplify_Backend SHALL use Amplify's built-in CORS configuration instead of manual API Gateway settings
5. WHERE custom infrastructure is required, THE Amplify_Backend SHALL use addOutput to expose values to the frontend
