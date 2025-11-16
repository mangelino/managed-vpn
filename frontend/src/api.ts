import { generateClient } from 'aws-amplify/data'
import type { Schema } from '../../amplify/data/resource'

// Generate the typed API client
const client = generateClient<Schema>()

export interface InstanceResponse {
  message: string
  instanceId?: string
  state?: string
}

export interface ConfigResponse {
  parameterName: string
  peerConfig?: string
  instanceName?: string
  message?: string
}

/**
 * Start the VPN instance
 */
export async function startInstance(): Promise<InstanceResponse> {
  try {
    const { data, errors } = await client.queries.startInstance()
    
    if (errors && errors.length > 0) {
      throw new Error(errors[0].message)
    }
    
    if (!data) {
      throw new Error('No data returned from startInstance')
    }
    
    return {
      message: data.message,
      instanceId: data.instanceId ?? undefined,
      state: data.state ?? undefined,
    }
  } catch (error) {
    console.error('Error starting instance:', error)
    throw error
  }
}

/**
 * Stop the VPN instance
 */
export async function stopInstance(): Promise<InstanceResponse> {
  try {
    const { data, errors } = await client.queries.stopInstance()
    
    if (errors && errors.length > 0) {
      throw new Error(errors[0].message)
    }
    
    if (!data) {
      throw new Error('No data returned from stopInstance')
    }
    
    return {
      message: data.message,
      instanceId: data.instanceId ?? undefined,
      state: data.state ?? undefined,
    }
  } catch (error) {
    console.error('Error stopping instance:', error)
    throw error
  }
}

/**
 * Get the peer configuration
 */
export async function getConfig(): Promise<ConfigResponse> {
  try {
    const { data, errors } = await client.queries.getConfig()
    
    if (errors && errors.length > 0) {
      throw new Error(errors[0].message)
    }
    
    if (!data) {
      throw new Error('No data returned from getConfig')
    }
    
    return {
      parameterName: data.parameterName,
      peerConfig: data.peerConfig ?? undefined,
      instanceName: data.instanceName ?? undefined,
      message: data.message ?? undefined,
    }
  } catch (error) {
    console.error('Error getting config:', error)
    throw error
  }
}

/**
 * Retry a function with exponential backoff
 */
export async function retryWithBackoff<T>(
  fn: () => Promise<T>,
  maxRetries: number = 3,
  initialDelay: number = 1000
): Promise<T> {
  let lastError: Error | undefined
  
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      return await fn()
    } catch (error) {
      lastError = error as Error
      
      if (attempt < maxRetries - 1) {
        const delay = initialDelay * Math.pow(2, attempt)
        console.log(`Retry attempt ${attempt + 1} after ${delay}ms`)
        await new Promise(resolve => setTimeout(resolve, delay))
      }
    }
  }
  
  throw lastError || new Error('Max retries exceeded')
}
