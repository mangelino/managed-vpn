import { Amplify } from 'aws-amplify'
import { signIn, signOut, getCurrentUser, fetchAuthSession, SignInOutput } from 'aws-amplify/auth'
import outputs from '../../amplify_outputs.json'

// Configure Amplify with backend outputs
Amplify.configure(outputs)

export interface AuthUser {
  username: string
  userId: string
  signInDetails?: SignInOutput['nextStep']
}

/**
 * Sign in with email and password
 */
export async function signInUser(email: string, password: string): Promise<SignInOutput> {
  try {
    const result = await signIn({
      username: email,
      password,
    })
    return result
  } catch (error) {
    console.error('Sign in error:', error)
    throw error
  }
}

/**
 * Sign out the current user
 */
export async function signOutUser(): Promise<void> {
  try {
    await signOut()
  } catch (error) {
    console.error('Sign out error:', error)
    throw error
  }
}

/**
 * Get the currently authenticated user
 */
export async function getAuthenticatedUser(): Promise<AuthUser | null> {
  try {
    const user = await getCurrentUser()
    return {
      username: user.username,
      userId: user.userId,
    }
  } catch (error) {
    // User is not authenticated
    return null
  }
}

/**
 * Get the current auth session with tokens
 */
export async function getAuthSession() {
  try {
    const session = await fetchAuthSession()
    return session
  } catch (error) {
    console.error('Error fetching auth session:', error)
    throw error
  }
}

/**
 * Get the ID token for API authentication
 */
export async function getIdToken(): Promise<string | null> {
  try {
    const session = await getAuthSession()
    return session.tokens?.idToken?.toString() ?? null
  } catch (error) {
    console.error('Error getting ID token:', error)
    return null
  }
}

/**
 * Check if user is authenticated
 */
export async function isAuthenticated(): Promise<boolean> {
  const user = await getAuthenticatedUser()
  return user !== null
}
