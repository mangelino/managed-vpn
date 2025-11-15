# VPN Service CDK Project

This CDK project deploys a WireGuard VPN server directly to an Amazon EC2 instance. The instance runs the `linuxserver/wireguard` container with the WireGuard kernel module loaded on the host, exposing a VPN endpoint on UDP port 51820.

## Architecture

- **Amazon EC2**: Single Amazon Linux 2 instance placed in a public subnet with a static security group
- **User data bootstrap**: Installs Docker, loads the WireGuard kernel module (via `modprobe`), and starts the container with `NET_ADMIN`/`SYS_MODULE` capabilities
- **Public VPC**: Creates VPC with public subnets and internet gateway for public access
- **Security Group**: Permits inbound UDP traffic on port 51820 from anywhere
- **Container**: Uses `linuxserver/wireguard:latest` with environment variables configured for VPN functionality
- **SSM Parameter Store**: Peer configuration is uploaded automatically to Parameter Store for easy retrieval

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

The deployment will output information about the EC2 instance, including its public IP address. Note: The public IP may change if the instance is replaced.

## Finding the WireGuard Endpoint

After deployment, find the public IP of the EC2 instance:

1. Go to EC2 Console > Instances > `WireGuardInstance`
2. Note the public IPv4 address in the details pane

Alternatively, use AWS CLI:

```bash
aws ec2 describe-instances --filters "Name=tag:Name,Values=VpnServiceStack/WireGuardInstance" \
  --query "Reservations[0].Instances[0].PublicIpAddress" --output text
```

## Retrieving WireGuard Client Configuration

To get the client configuration file for connecting to the VPN:

1. After deployment, note the stack output `PeerConfigParameter` for the Parameter Store path
2. Retrieve the configuration via AWS CLI:
   ```bash
   aws ssm get-parameter --name <parameter-path-from-output> --with-decryption --query 'Parameter.Value' --output text > peer0.conf
   ```
3. (Optional) You can still SSH to the EC2 instance (associate a key pair or use SSM Session Manager) to inspect `/srv/wireguard/config/peer0/peer0.conf` or run `docker logs wireguard` if needed

## Usage

1. Deploy the stack as described above
2. Obtain the client configuration from SSM Parameter Store
3. Import the config into your WireGuard client
4. Connect to start routing traffic through the EC2-hosted WireGuard server

## Cost Considerations

- EC2 pricing: ~\$0.023/hr for t3.small plus EBS storage
- Additional costs: VPC (minimal) and data transfer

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
