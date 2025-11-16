import { type ClientSchema, a, defineData } from '@aws-amplify/backend';
import { instanceManager } from '../functions/instance-manager/resource';

/**
 * Define the GraphQL schema for the VPN control plane API
 * All queries require Cognito User Pool authentication
 */
const schema = a.schema({
  // Response type for instance operations (start/stop)
  InstanceResponse: a.customType({
    message: a.string().required(),
    instanceId: a.string(),
    state: a.string(),
  }),

  // Response type for configuration retrieval
  ConfigResponse: a.customType({
    parameterName: a.string().required(),
    peerConfig: a.string(),
    instanceName: a.string(),
    message: a.string(),
  }),

  // Custom query to start a WireGuard VPN instance
  startInstance: a
    .query()
    .returns(a.ref('InstanceResponse'))
    .authorization((allow) => [allow.authenticated()])
    .handler(
      a.handler.function(instanceManager)
    ),

  // Custom query to stop the WireGuard VPN instance
  stopInstance: a
    .query()
    .returns(a.ref('InstanceResponse'))
    .authorization((allow) => [allow.authenticated()])
    .handler(
      a.handler.function(instanceManager)
    ),

  // Custom query to retrieve peer configuration
  getConfig: a
    .query()
    .returns(a.ref('ConfigResponse'))
    .authorization((allow) => [allow.authenticated()])
    .handler(
      a.handler.function(instanceManager)
    ),
});

export type Schema = ClientSchema<typeof schema>;

export const data = defineData({
  schema,
  authorizationModes: {
    defaultAuthorizationMode: 'userPool',
  },
});
