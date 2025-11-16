import { defineBackend } from '@aws-amplify/backend';
import { PolicyStatement } from 'aws-cdk-lib/aws-iam';
import { auth } from './auth/resource';
import { data } from './data/resource';
import { instanceManager } from './functions/instance-manager/resource';
import { VpnInfrastructureStack } from './custom-resources/vpn-infrastructure';

/**
 * @see https://docs.amplify.aws/react/build-a-backend/ to add storage, functions, and more
 */
const backend = defineBackend({
  auth,
  data,
  instanceManager,
});

// Add custom VPN infrastructure stack
const vpnStack = new VpnInfrastructureStack(
  backend.createStack('VpnInfrastructure'),
  'VpnInfrastructureStack'
);

// Configure Lambda function environment variables using stack properties
backend.instanceManager.addEnvironment('LAUNCH_TEMPLATE_ID', vpnStack.launchTemplateId);
backend.instanceManager.addEnvironment('PARAMETER_NAME', vpnStack.parameterName);
backend.instanceManager.addEnvironment('INSTANCE_TAG_KEY', vpnStack.instanceTagKey);
backend.instanceManager.addEnvironment('INSTANCE_TAG_VALUE', vpnStack.instanceTagValue);
backend.instanceManager.addEnvironment('INSTANCE_NAME', vpnStack.instanceName);

// Add IAM permissions for EC2 operations
backend.instanceManager.resources.lambda.addToRolePolicy(
  new PolicyStatement({
    actions: [
      'ec2:RunInstances',
      'ec2:StartInstances',
      'ec2:TerminateInstances',
      'ec2:DescribeInstances',
      'ec2:CreateTags',
    ],
    resources: ['*'],
  })
);

// Add IAM permissions for SSM operations
backend.instanceManager.resources.lambda.addToRolePolicy(
  new PolicyStatement({
    actions: ['ssm:GetParameter', 'ssm:PutParameter'],
    resources: [vpnStack.parameterArn],
  })
);

// Add IAM permission to pass role to EC2 instance
backend.instanceManager.resources.lambda.addToRolePolicy(
  new PolicyStatement({
    actions: ['iam:PassRole'],
    resources: [vpnStack.instanceRoleArn],
  })
);

// Grant the data resource permission to invoke the instance manager function
backend.data.resources.graphqlApi.grantQuery(
  backend.instanceManager.resources.lambda,
  'startInstance',
  'stopInstance',
  'getConfig'
);

// Add outputs for frontend consumption
// Amplify automatically generates amplify_outputs.json with auth and data configuration
// Add custom outputs for VPN infrastructure details if needed by frontend
backend.addOutput({
  custom: {
    VPN: {
      region: vpnStack.region,
      stackName: vpnStack.stackName,
    },
  },
});
