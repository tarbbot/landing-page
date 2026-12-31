import { Amplify } from 'aws-amplify';

// Amplify marks a sign-in as started before it leaves for Cognito and waits for its end ever after. Whoever gave up
// there, or came back with an error, would never sign in again: without a code in the address, the mark is stale.
export const forgetUnfinishedSignIn = () => {
  if (new URLSearchParams(window.location.search).has('code')) return;
  Object.keys(localStorage)
    .filter((k) => k.endsWith('.inflightOAuth'))
    .forEach((k) => localStorage.removeItem(k));
};
forgetUnfinishedSignIn();

Amplify.configure({
  Auth: {
    Cognito: {
      userPoolId: process.env.REACT_APP_COGNITO_USER_POOL_ID!,
      userPoolClientId: process.env.REACT_APP_COGNITO_APP_CLIENT_ID!,
      loginWith: {
        oauth: {
          domain: process.env.REACT_APP_COGNITO_DOMAIN!,
          scopes: ['email', 'openid', 'profile'],
          redirectSignIn: [process.env.REACT_APP_COGNITO_REDIRECT_SIGN_IN!],
          redirectSignOut: [process.env.REACT_APP_COGNITO_REDIRECT_SIGN_OUT!],
          responseType: 'code',
        },
      },
    },
  },
});
