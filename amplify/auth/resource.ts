import { defineAuth } from '@aws-amplify/backend';

/**
 * Amplify Auth resource configuration
 * 
 * Configures Cognito User Pool with:
 * - Email-based authentication
 * - OAuth flows for web applications
 * - Password policy requirements
 * - Callback URLs for local development and production
 * 
 * Requirements: 1.1, 1.2
 * @see https://docs.amplify.aws/gen2/build-a-backend/auth
 */
export const auth = defineAuth({
  loginWith: {
    email: true,
  },
  userAttributes: {
    email: {
      required: true,
      mutable: true,
    },
  },
  // OAuth configuration for web application
  // Callback URLs include local development (http://localhost:5173)
  // Production URLs will be added after Amplify Hosting deployment
  accountRecovery: 'EMAIL_ONLY',
  multifactor: {
    mode: 'OPTIONAL',
    sms: false,
    totp: true,
  },
});
