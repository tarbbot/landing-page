// Amplify, configured, in its own chunk: load it with `import('../lib/auth')`, never statically, so the public pages
// paint before it arrives. Importing it also finishes a sign-in returning from Cognito (its OAuth listener runs once
// the configuration is in).
export { forgetUnfinishedSignIn } from '../amplifyConfig';
export { fetchAuthSession, getCurrentUser, signIn, signInWithRedirect, signOut } from 'aws-amplify/auth';
