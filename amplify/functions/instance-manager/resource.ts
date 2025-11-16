import { defineFunction } from '@aws-amplify/backend';

export const instanceManager = defineFunction({
  name: 'instance-manager',
  entry: './handler.ts',
  timeoutSeconds: 30,
  runtime: 18,
  resourceGroupName: 'data'
});
