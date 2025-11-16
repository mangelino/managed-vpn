import * as cdk from "aws-cdk-lib";
import * as ec2 from "aws-cdk-lib/aws-ec2";
import * as iam from "aws-cdk-lib/aws-iam";
import * as ssm from "aws-cdk-lib/aws-ssm";
import { Construct } from "constructs";

/**
 * Custom CDK stack for VPN infrastructure components not natively supported by Amplify.
 * This includes VPC, Security Groups, EC2 Launch Template, and SSM Parameter Store.
 */
export class VpnInfrastructureStack extends cdk.Stack {
  public readonly launchTemplateId: string;
  public readonly parameterName: string;
  public readonly parameterArn: string;
  public readonly instanceTagKey: string;
  public readonly instanceTagValue: string;
  public readonly instanceName: string;
  public readonly instanceRoleArn: string;

  constructor(scope: Construct, id: string, props?: cdk.StackProps) {
    super(scope, id, props);

    // Create VPC with public subnets (2 AZs, no NAT gateways for cost optimization)
    const vpc = new ec2.Vpc(this, "Vpc", {
      maxAzs: 2,
      natGateways: 0, // No NAT for cost, instances will have public IPs
    });

    // Security Group for WireGuard VPN traffic
    const securityGroup = new ec2.SecurityGroup(this, "ServiceSecurityGroup", {
      vpc,
      description: "Allow WireGuard VPN traffic",
    });

    // Allow inbound UDP traffic on port 51820 from anywhere
    securityGroup.addIngressRule(
      ec2.Peer.anyIpv4(),
      ec2.Port.udp(51820),
      "WireGuard port"
    );

    // WireGuard container environment configuration
    const wireguardEnv = {
      PUID: "1000",
      PGID: "1000",
      TZ: "Europe/London",
      PEERS: "peer0",
      PEERDNS: "auto",
      ALLOWEDIPS: "0.0.0.0/0",
      INTERNAL_SUBNET: "10.13.13.0",
    };

    // Build Docker environment arguments string
    const dockerEnvArgs = Object.entries(wireguardEnv)
      .map(([key, value]) => `-e ${key}=${value}`)
      .join(" ");

    // SSM Parameter for storing peer configuration
    const stack = cdk.Stack.of(this);
    const parameterName = `/vpn-service/${stack.stackName}/peer0`;
    const peerConfigParameter = new ssm.StringParameter(
      this,
      "PeerConfigParameterResource",
      {
        parameterName,
        stringValue: "PENDING",
        dataType: ssm.ParameterDataType.TEXT,
      }
    );
    const parameterArn = peerConfigParameter.parameterArn;

    // IAM role for EC2 instance with SSM and parameter store permissions
    const instanceRole = new iam.Role(this, "WireGuardInstanceRole", {
      assumedBy: new iam.ServicePrincipal("ec2.amazonaws.com"),
    });

    // Add SSM managed instance core policy for Systems Manager access
    instanceRole.addManagedPolicy(
      iam.ManagedPolicy.fromAwsManagedPolicyName("AmazonSSMManagedInstanceCore")
    );

    // Add permission to write peer configuration to SSM parameter
    instanceRole.addToPolicy(
      new iam.PolicyStatement({
        actions: ["ssm:PutParameter"],
        resources: [parameterArn],
      })
    );

    // Create instance profile for the IAM role
    const instanceProfile = new iam.CfnInstanceProfile(
      this,
      "WireGuardInstanceProfile",
      {
        roles: [instanceRole.roleName],
      }
    );

    // User data script for instance initialization
    const userData = ec2.UserData.forLinux();
    userData.addCommands(
      "set -xe",
      "dnf update -y",
      "dnf install -y awscli docker wireguard-tools kernel-modules-extra",
      "systemctl enable docker",
      "systemctl start docker",
      "echo 'wireguard' > /etc/modules-load.d/wireguard.conf",
      "modprobe wireguard || true",
      "mkdir -p /srv/wireguard/config",
      "docker rm -f wireguard || true",
      "docker pull linuxserver/wireguard:latest",
      [
        "docker run -d --name wireguard",
        "--cap-add=NET_ADMIN --cap-add=SYS_MODULE",
        "--restart unless-stopped",
        "-v /srv/wireguard/config:/config",
        "-p 51820:51820/udp",
        dockerEnvArgs,
        "linuxserver/wireguard:latest",
      ].join(" ")
    );

    // Wait for WireGuard config generation and upload to SSM
    userData.addCommands(
      `PARAMETER_NAME="${parameterName}"`,
      "CONFIG_PATH=/srv/wireguard/config/peer_peer0/peer_peer0.png",
      "echo 'Waiting for WireGuard configuration file...' ",
      'while [ ! -f "$CONFIG_PATH" ]; do sleep 5; done',
      'CONFIG_VALUE=$(base64 -w 0 "$CONFIG_PATH")',
      'aws ssm put-parameter --name "$PARAMETER_NAME" --type SecureString --value "$CONFIG_VALUE" --overwrite'
    );

    // EC2 Launch Template configuration
    const machineImage = ec2.MachineImage.latestAmazonLinux2023({});
    const instanceType = ec2.InstanceType.of(
      ec2.InstanceClass.T3,
      ec2.InstanceSize.SMALL
    );
    const userDataBase64 = cdk.Fn.base64(userData.render());
    
    // Tags for instance management
    const instanceTagKey = "VpnServiceManaged";
    const instanceTagValue = "true";
    const instanceName = `${stack.stackName}-WireGuard`;

    // Create EC2 Launch Template
    const launchTemplate = new ec2.CfnLaunchTemplate(
      this,
      "WireGuardLaunchTemplate",
      {
        launchTemplateData: {
          imageId: machineImage.getImage(this).imageId,
          instanceType: instanceType.toString(),
          iamInstanceProfile: {
            arn: instanceProfile.attrArn,
          },
          networkInterfaces: [
            {
              deviceIndex: 0,
              associatePublicIpAddress: true,
              subnetId: vpc.publicSubnets[0].subnetId,
              groups: [securityGroup.securityGroupId],
            },
          ],
          userData: userDataBase64,
          blockDeviceMappings: [
            {
              deviceName: "/dev/xvda",
              ebs: {
                volumeSize: 20,
                encrypted: true,
                volumeType: "gp3",
              },
            },
          ],
          tagSpecifications: [
            {
              resourceType: "instance",
              tags: [
                { key: "Name", value: instanceName },
                { key: instanceTagKey, value: instanceTagValue },
              ],
            },
            {
              resourceType: "volume",
              tags: [
                { key: "Name", value: `${instanceName}-volume` },
                { key: instanceTagKey, value: instanceTagValue },
              ],
            },
          ],
        },
      }
    );

    // Export stack outputs for use by Lambda function
    new cdk.CfnOutput(this, "LaunchTemplateId", {
      value: launchTemplate.ref,
      description: "EC2 Launch Template ID for WireGuard instances",
      exportName: `${stack.stackName}-LaunchTemplateId`,
    });

    new cdk.CfnOutput(this, "ParameterName", {
      value: parameterName,
      description: "SSM Parameter name for peer configuration",
      exportName: `${stack.stackName}-ParameterName`,
    });

    new cdk.CfnOutput(this, "ParameterArn", {
      value: parameterArn,
      description: "SSM Parameter ARN for IAM permissions",
      exportName: `${stack.stackName}-ParameterArn`,
    });

    new cdk.CfnOutput(this, "InstanceTagKey", {
      value: instanceTagKey,
      description: "Tag key for managed instances",
      exportName: `${stack.stackName}-InstanceTagKey`,
    });

    new cdk.CfnOutput(this, "InstanceTagValue", {
      value: instanceTagValue,
      description: "Tag value for managed instances",
      exportName: `${stack.stackName}-InstanceTagValue`,
    });

    new cdk.CfnOutput(this, "InstanceName", {
      value: instanceName,
      description: "Name tag for WireGuard instances",
      exportName: `${stack.stackName}-InstanceName`,
    });

    new cdk.CfnOutput(this, "InstanceRoleArn", {
      value: instanceRole.roleArn,
      description: "IAM role ARN for EC2 instances",
      exportName: `${stack.stackName}-InstanceRoleArn`,
    });

    new cdk.CfnOutput(this, "SecurityGroupId", {
      value: securityGroup.securityGroupId,
      description: "Security Group ID for WireGuard instances",
      exportName: `${stack.stackName}-SecurityGroupId`,
    });

    new cdk.CfnOutput(this, "VpcId", {
      value: vpc.vpcId,
      description: "VPC ID for WireGuard infrastructure",
      exportName: `${stack.stackName}-VpcId`,
    });

    // Assign public properties for use in backend.ts
    this.launchTemplateId = launchTemplate.ref;
    this.parameterName = parameterName;
    this.parameterArn = parameterArn;
    this.instanceTagKey = instanceTagKey;
    this.instanceTagValue = instanceTagValue;
    this.instanceName = instanceName;
    this.instanceRoleArn = instanceRole.roleArn;
  }
}
