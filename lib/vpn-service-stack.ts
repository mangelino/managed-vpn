import * as cdk from "aws-cdk-lib";
import * as ec2 from "aws-cdk-lib/aws-ec2";
import * as iam from "aws-cdk-lib/aws-iam";
import { Construct } from "constructs";

export class VpnServiceStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props?: cdk.StackProps) {
    super(scope, id, props);

    // Create VPC with public subnets
    const vpc = new ec2.Vpc(this, "Vpc", {
      maxAzs: 2,
      natGateways: 0, // No NAT for cost, service will have public IPs
    });

    // Security Group for the service
    const securityGroup = new ec2.SecurityGroup(this, "ServiceSecurityGroup", {
      vpc,
      description: "Allow WireGuard VPN traffic",
    });
    securityGroup.addIngressRule(
      ec2.Peer.anyIpv4(),
      ec2.Port.udp(51820),
      "WireGuard port"
    );

    const wireguardEnv = {
      PUID: "1000",
      PGID: "1000",
      TZ: "Europe/London",
      PEERS: "peer0",
      PEERDNS: "auto",
      ALLOWEDIPS: "0.0.0.0/0",
      INTERNAL_SUBNET: "10.13.13.0",
    };

    const dockerEnvArgs = Object.entries(wireguardEnv)
      .map(([key, value]) => `-e ${key}=${value}`)
      .join(" ");

    const stack = cdk.Stack.of(this);
    const parameterName = `/vpn-service/${stack.stackName}/peer0`;
    const parameterArn = stack.formatArn({
      service: "ssm",
      resource: "parameter",
      resourceName: parameterName.replace(/^\//, ""),
    });

    const instanceRole = new iam.Role(this, "WireGuardInstanceRole", {
      assumedBy: new iam.ServicePrincipal("ec2.amazonaws.com"),
    });
    instanceRole.addToPolicy(
      new iam.PolicyStatement({
        actions: ["ssm:PutParameter"],
        resources: [parameterArn],
      })
    );

    const userData = ec2.UserData.forLinux();
    userData.addCommands(
      "set -xe",
      "yum update -y",
      "yum install -y awscli",
      "amazon-linux-extras install docker -y",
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
    userData.addCommands(
      `PARAMETER_NAME="${parameterName}"`,
      "CONFIG_PATH=/srv/wireguard/config/peer0/peer0.conf",
      "echo 'Waiting for WireGuard configuration file...' ",
      'while [ ! -f "$CONFIG_PATH" ]; do sleep 5; done',
      'CONFIG_VALUE=$(cat "$CONFIG_PATH")',
      'aws ssm put-parameter --name "$PARAMETER_NAME" --type SecureString --value "$CONFIG_VALUE" --overwrite'
    );

    new ec2.Instance(this, "WireGuardInstance", {
      vpc,
      vpcSubnets: { subnetType: ec2.SubnetType.PUBLIC },
      instanceType: ec2.InstanceType.of(
        ec2.InstanceClass.T3,
        ec2.InstanceSize.SMALL
      ),
      machineImage: ec2.MachineImage.latestAmazonLinux({
        generation: ec2.AmazonLinuxGeneration.AMAZON_LINUX_2,
        edition: ec2.AmazonLinuxEdition.STANDARD,
        virtualization: ec2.AmazonLinuxVirt.HVM,
        storage: ec2.AmazonLinuxStorage.GENERAL_PURPOSE,
        cpuType: ec2.AmazonLinuxCpuType.X86_64,
      }),
      securityGroup,
      role: instanceRole,
      userData,
      associatePublicIpAddress: true,
      blockDevices: [
        {
          deviceName: "/dev/xvda",
          volume: ec2.BlockDeviceVolume.ebs(20, { encrypted: true }),
        },
      ],
    });

    new cdk.CfnOutput(this, "PeerConfigParameter", {
      value: parameterName,
      description: "SSM Parameter storing the peer configuration.",
    });
  }
}
