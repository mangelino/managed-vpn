import * as cdk from "aws-cdk-lib";
import * as ec2 from "aws-cdk-lib/aws-ec2";
import * as iam from "aws-cdk-lib/aws-iam";
import * as lambda from "aws-cdk-lib/aws-lambda";
import * as apigateway from "aws-cdk-lib/aws-apigateway";
import * as cognito from "aws-cdk-lib/aws-cognito";
import * as ssm from "aws-cdk-lib/aws-ssm";
import * as path from "path";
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

    const instanceRole = new iam.Role(this, "WireGuardInstanceRole", {
      assumedBy: new iam.ServicePrincipal("ec2.amazonaws.com"),
    });
    instanceRole.addManagedPolicy(
      iam.ManagedPolicy.fromAwsManagedPolicyName("AmazonSSMManagedInstanceCore")
    );
    instanceRole.addToPolicy(
      new iam.PolicyStatement({
        actions: ["ssm:PutParameter"],
        resources: [parameterArn],
      })
    );

    const instanceProfile = new iam.CfnInstanceProfile(
      this,
      "WireGuardInstanceProfile",
      {
        roles: [instanceRole.roleName],
      }
    );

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
    userData.addCommands(
      `PARAMETER_NAME="${parameterName}"`,
      "CONFIG_PATH=/srv/wireguard/config/peer_peer0/peer_peer0.png",
      "echo 'Waiting for WireGuard configuration file...' ",
      'while [ ! -f "$CONFIG_PATH" ]; do sleep 5; done',
      'CONFIG_VALUE=$(base64 -w 0 "$CONFIG_PATH")',
      'aws ssm put-parameter --name "$PARAMETER_NAME" --type SecureString --value "$CONFIG_VALUE" --overwrite'
    );

    const machineImage = ec2.MachineImage.latestAmazonLinux2023({});
    const instanceType = ec2.InstanceType.of(
      ec2.InstanceClass.T3,
      ec2.InstanceSize.SMALL
    );
    const userDataBase64 = cdk.Fn.base64(userData.render());
    const instanceTagKey = "VpnServiceManaged";
    const instanceTagValue = "true";
    const instanceName = `${stack.stackName}-WireGuard`;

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

    const userPool = new cognito.UserPool(this, "ControlPlaneUserPool", {
      selfSignUpEnabled: false,
      signInAliases: { email: true },
    });
    const userPoolDomain = userPool.addDomain("ControlPlaneDomain", {
      cognitoDomain: {
        domainPrefix: "vpn-wired",
      },
    });
    const callbackUrls = [
      "http://127.0.0.1:5173/",
      "http://127.0.0.1:5173/callback",
      "http://localhost:5173/",
      "http://localhost:5173/callback",
    ];
    const userPoolClient = userPool.addClient("ControlPlaneClient", {
      authFlows: {
        adminUserPassword: true,
        userPassword: true,
      },
      generateSecret: false,
      oAuth: {
        callbackUrls,
        logoutUrls: callbackUrls,
        flows: {
          implicitCodeGrant: true,
        },
        scopes: [cognito.OAuthScope.OPENID, cognito.OAuthScope.EMAIL],
      },
      supportedIdentityProviders: [
        cognito.UserPoolClientIdentityProvider.COGNITO,
      ],
    });

    const controlPlaneFunction = new lambda.Function(
      this,
      "ControlPlaneFunction",
      {
        runtime: lambda.Runtime.NODEJS_18_X,
        handler: "index.handler",
        code: lambda.Code.fromAsset(
          path.join(__dirname, "..", "lambda", "control-plane")
        ),
        timeout: cdk.Duration.seconds(30),
        environment: {
          LAUNCH_TEMPLATE_ID: launchTemplate.ref,
          PARAMETER_NAME: parameterName,
          INSTANCE_TAG_KEY: instanceTagKey,
          INSTANCE_TAG_VALUE: instanceTagValue,
          INSTANCE_NAME: instanceName,
        },
      }
    );
    const instancesArn = stack.formatArn({
      service: "ec2",
      resource: "instance",
      resourceName: "*",
    });
    const managedInstanceCondition = {
      StringEquals: {
        [`ec2:ResourceTag/${instanceTagKey}`]: instanceTagValue,
      },
    };
    controlPlaneFunction.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ["ec2:RunInstances", "ec2:CreateTags"],
        resources: [
          stack.formatArn({
            service: "ec2",
            resource: "instance",
            resourceName: "*",
          }),
          stack.formatArn({
            service: "ec2",
            resource: "volume",
            resourceName: "*",
          }),
          stack.formatArn({
            service: "ec2",
            resource: "subnet",
            resourceName: "*",
          }),
          `arn:aws:ec2:${this.region}::image/*`,
          stack.formatArn({
            service: "ec2",
            resource: "network-interface",
            resourceName: "*",
          }),
          stack.formatArn({
            service: "ec2",
            resource: "security-group",
            resourceName: securityGroup.securityGroupId,
          }),
          stack.formatArn({
            service: "ec2",
            resource: "launch-template",
            resourceName: launchTemplate.attrLaunchTemplateId,
          }),
        ],
      })
    );
    controlPlaneFunction.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ["ec2:StartInstances", "ec2:TerminateInstances"],
        resources: [instancesArn],
        conditions: managedInstanceCondition,
      })
    );
    controlPlaneFunction.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ["ec2:DescribeInstances"],
        resources: ["*"],
      })
    );
    controlPlaneFunction.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ["iam:PassRole"],
        resources: [instanceRole.roleArn],
      })
    );
    controlPlaneFunction.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ["ec2:CreateTags"],
        resources: ["*"],
      })
    );
    controlPlaneFunction.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ["ssm:GetParameter", "ssm:PutParameter"],
        resources: [parameterArn],
      })
    );

    const api = new apigateway.RestApi(this, "ControlPlaneApi", {
      restApiName: "VpnControlPlane",
      defaultCorsPreflightOptions: {
        allowOrigins: apigateway.Cors.ALL_ORIGINS,
        allowHeaders: ["Authorization", "Content-Type"],
        allowMethods: ["GET", "POST", "OPTIONS"],
      },
    });
    const authorizer = new apigateway.CognitoUserPoolsAuthorizer(
      this,
      "ControlPlaneAuthorizer",
      {
        cognitoUserPools: [userPool],
      }
    );
    const lambdaIntegration = new apigateway.LambdaIntegration(
      controlPlaneFunction
    );

    const corsResponseHeaders = {
      "Access-Control-Allow-Origin": "'*'",
      "Access-Control-Allow-Headers": "'*'",
    };
    api.addGatewayResponse("UnauthorizedGatewayResponse", {
      type: apigateway.ResponseType.UNAUTHORIZED,
      responseHeaders: corsResponseHeaders,
    });
    api.addGatewayResponse("AccessDeniedGatewayResponse", {
      type: apigateway.ResponseType.ACCESS_DENIED,
      responseHeaders: corsResponseHeaders,
    });

    api.root.addResource("start").addMethod("POST", lambdaIntegration, {
      authorizer,
      authorizationType: apigateway.AuthorizationType.COGNITO,
    });
    api.root.addResource("stop").addMethod("POST", lambdaIntegration, {
      authorizer,
      authorizationType: apigateway.AuthorizationType.COGNITO,
    });
    api.root.addResource("config").addMethod("GET", lambdaIntegration, {
      authorizer,
      authorizationType: apigateway.AuthorizationType.COGNITO,
    });

    new cdk.CfnOutput(this, "PeerConfigParameter", {
      value: peerConfigParameter.parameterName,
      description: "SSM Parameter storing the peer configuration.",
    });
    new cdk.CfnOutput(this, "ControlPlaneEndpoint", {
      value: api.url ?? "",
      description: "Invoke URL for the VPN control plane API.",
    });
    new cdk.CfnOutput(this, "UserPoolId", {
      value: userPool.userPoolId,
      description: "Cognito User Pool controlling API access.",
    });
    new cdk.CfnOutput(this, "UserPoolClientId", {
      value: userPoolClient.userPoolClientId,
      description: "Cognito User Pool client ID for authentication.",
    });
    new cdk.CfnOutput(this, "CognitoHostedDomain", {
      value: `https://${userPoolDomain.domainName}.auth.${stack.region}.amazoncognito.com`,
      description: "Hosted UI domain for Cognito authentication.",
    });
  }
}
