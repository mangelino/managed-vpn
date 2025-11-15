# VPN Service CDK Project

This CDK project deploys a WireGuard VPN control plane that creates Amazon EC2 instances on demand. The EC2 instance runs the `linuxserver/wireguard` container with the WireGuard kernel module loaded on the host and exposes a VPN endpoint on UDP port 51820. Control actions (start, stop, retrieve peer config) are provided through an authenticated API Gateway endpoint protected by Amazon Cognito.

## Architecture

- **Control Plane API**: Amazon API Gateway + AWS Lambda provide `/start`, `/stop`, and `/config` endpoints
- **Authentication**: Amazon Cognito User Pool/User Pool Client secure the API using bearer tokens
- **Amazon EC2**: Launch template defines the WireGuard instance (Amazon Linux 2023, Docker install, module loading, container run commands)
- **User data bootstrap**: Installs Docker, loads the WireGuard kernel module (`modprobe`), and starts the container with `NET_ADMIN`/`SYS_MODULE` capabilities
- **Public VPC**: Creates VPC with public subnets and internet gateway for public access
- **Security Group**: Permits inbound UDP traffic on port 51820 from anywhere
- **SSM Parameter Store**: Peer configuration is uploaded automatically for out-of-band retrieval

## Prerequisites

- AWS CLI configured with appropriate credentials
- CDK CLI installed (`npm install -g aws-cdk`)
- Node.js (version 18 or later recommended)
- AWS account with permissions to create VPC, EC2, and related resources

## Deployment

1. **Install dependencies**:

   ```bash
   npm install
   ```

2. **Bootstrap CDK (first time only)**:

   ```bash
   cdk bootstrap
   ```

3. **Synthesize the CloudFormation template**:

   ```bash
   cdk synth
   ```

4. **Deploy the stack**:
   ```bash
   cdk deploy
   ```

The deployment outputs:

- `ControlPlaneEndpoint`: API Gateway invoke URL
- `PeerConfigParameter`: Parameter Store path where the peer config is stored
- `UserPoolId` and `UserPoolClientId`: Configure your Cognito users/applications
- `CognitoHostedDomain`: The fully-qualified hosted UI domain (`vpn-wired`) for interactive logins

## Control Plane API

1. Create users in the Cognito User Pool (e.g., via AWS Console or `aws cognito-idp admin-create-user`).
2. Authenticate using the User Pool Client to obtain an ID token (SRP / hosted UI / AdminInitiateAuth).
3. Call the API with the `Authorization` header set to the Cognito IdToken.

Endpoints:

- `POST /start` – Launches a WireGuard instance (or resumes the stopped instance). Response includes `instanceId` and current state.
- `POST /stop` – Stops the managed instance if it is running.
- `GET /config` – Returns the decrypted peer configuration stored in SSM (base64-encoded PNG of the peer QR code, if available).

Example call:

```bash
curl -X POST "$CONTROL_PLANE_ENDPOINT/start" \
  -H "Authorization: $ID_TOKEN"
```

## Retrieving WireGuard Client Configuration

To get the client configuration file for connecting to the VPN:

1. Start the instance through the control plane (`POST /start`) and wait for the config to be generated.
2. Call `GET /config` on the control plane API. The response payload includes a base64-encoded PNG containing the peer QR code (suitable for scanning with WireGuard clients).
3. (Optional) You can still SSH/SSM to the EC2 instance (associate a key pair manually after launch) to inspect `/srv/wireguard/config/peer0/peer0.conf` or `docker logs wireguard` if needed.

## Usage

1. Deploy the stack as described above
2. Create Cognito users/clients for operators
3. Use the control plane API to start/stop the WireGuard instance when required
4. Retrieve the peer configuration and import it into your WireGuard client
5. Connect to start routing traffic through the EC2-hosted WireGuard server

## Local Frontend

A lightweight frontend is available under `frontend/` for local testing.

1. Install dependencies (already needed for CDK): `npm install`
2. Start the static server:
   ```bash
   npm run frontend
   ```
   The page is served at http://127.0.0.1:5173.
3. Copy the `CognitoHostedDomain` output value into the Hosted UI Domain field (add region-specific domain if you customize it) and paste the `UserPoolClientId`.
4. Click **Open Cognito Login**. You are redirected to the new managed Cognito login experience (`/oauth2/authorize`); authenticate there and Cognito returns you to the frontend with an ID token embedded in the URL fragment. The page captures the token automatically and stores it alongside your API base URL.
5. Confirm the API base URL (`ControlPlaneEndpoint` output), save settings, and use the buttons to call `/start`, `/stop`, and `/config`. The frontend renders the returned base64-encoded PNG inline (QR preview) and caches all settings in `localStorage`.

## Cost Considerations

- EC2 pricing: ~\$0.023/hr for t3.small plus EBS storage
- Additional costs: VPC (minimal), data transfer, API Gateway/Lambda invocations, and Cognito MAUs

## Security Notes

- Currently allows inbound traffic from anywhere on port 51820
- Adjust security group rules as needed for production use

## Useful Commands

- `npm run build` compile typescript to js
- `npm run watch` watch for changes and compile
- `npm run test` perform the jest unit tests
- `npx cdk deploy` deploy this stack to your default AWS account/region
- `npx cdk diff` compare deployed stack with current state
- `npx cdk synth` emits the synthesized CloudFormation template
- `npx cdk destroy` destroy the stack when done
