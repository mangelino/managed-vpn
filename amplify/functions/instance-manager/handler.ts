import {
  EC2Client,
  RunInstancesCommand,
  StartInstancesCommand,
  DescribeInstancesCommand,
  TerminateInstancesCommand,
} from "@aws-sdk/client-ec2";
import {
  SSMClient,
  GetParameterCommand,
  PutParameterCommand,
} from "@aws-sdk/client-ssm";

// AWS SDK clients
const ec2 = new EC2Client();
const ssm = new SSMClient();

// Environment variables
const {
  LAUNCH_TEMPLATE_ID,
  PARAMETER_NAME,
  INSTANCE_TAG_KEY,
  INSTANCE_TAG_VALUE,
  INSTANCE_NAME,
} = process.env;

// Type definitions
export interface InstanceResponse {
  message: string;
  instanceId?: string;
  state?: string;
}

export interface ConfigResponse {
  parameterName: string;
  peerConfig?: string | null;
  instanceName?: string;
  message?: string;
}

interface ManagedInstance {
  instanceId: string;
  state: string;
}

interface LambdaEvent {
  typeName?: string;
  identity?: {claims: {sub: string, scope: string, username: string}};
  arguments?: {
    [key:string]: any
  };
  fieldName?: string;
  
}

interface LambdaResponse {
  statusCode?: number;
  headers?: Record<string, string>;
  body?: string;
  [key: string]: any;
}

const RESPONSE_HEADERS = {
  "Content-Type": "application/json",
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "*",
};

/**
 * Lambda handler for VPN instance management
 * Supports both API Gateway and AppSync invocation patterns
 */
export const handler = async (event: LambdaEvent = {}): Promise<LambdaResponse> => {
  console.log("Event received:", JSON.stringify(event, null, 2));

  try {
    // Determine operation from AppSync field name or API Gateway route
    const operation = 
      event.fieldName 

    console.log("Operation:", operation);

    let payload: InstanceResponse | ConfigResponse;

    switch (operation) {
      case "startInstance":
    
        payload = await handleStart();
        break;

      case "stopInstance":
     
        payload = await handleStop();
        break;

      case "getConfig":
  
        payload = await handleConfig();
        break;

      default:
        return formatResponse(404, { message: "Operation not found" });
    }

    return formatResponse(200, payload);
  } catch (error) {
    console.error("Control plane error:", error);
    return formatResponse(500, {
      message: "Unexpected error",
      detail: error instanceof Error ? error.message : String(error),
    });
  }
};

/**
 * Extract operation name from API Gateway route path
 */
function extractOperationFromRoute(route: string): string {
  const normalized = route.toLowerCase();
  if (normalized.endsWith("/start")) return "start";
  if (normalized.endsWith("/stop")) return "stop";
  if (normalized.endsWith("/config")) return "config";
  return "";
}

/**
 * Format response for API Gateway or return payload for AppSync
 */
function formatResponse(statusCode: number, payload: any): LambdaResponse {
  // For AppSync, return payload directly
  if (statusCode === 200) {
    return payload;
  }
  
  // For API Gateway, return full HTTP response
  return {
    statusCode,
    headers: RESPONSE_HEADERS,
    body: JSON.stringify(payload),
  };
}

/**
 * Handle start instance operation
 * Checks for existing instances and launches new or starts stopped instance
 */
async function handleStart(): Promise<InstanceResponse> {
  const existing = await findManagedInstance();

  if (existing) {
    if (existing.state === "stopped") {
      await ec2.send(
        new StartInstancesCommand({ InstanceIds: [existing.instanceId] })
      );
      return {
        message: "Starting existing instance",
        instanceId: existing.instanceId,
        state: "pending",
      };
    }

    return {
      message: "Instance already in progress",
      instanceId: existing.instanceId,
      state: existing.state,
    };
  }

  // Launch new instance
  if (!LAUNCH_TEMPLATE_ID) {
    throw new Error("LAUNCH_TEMPLATE_ID environment variable not set");
  }

  const launchResult = await ec2.send(
    new RunInstancesCommand({
      LaunchTemplate: { LaunchTemplateId: LAUNCH_TEMPLATE_ID },
      MinCount: 1,
      MaxCount: 1,
    })
  );

  const launched = launchResult.Instances?.[0];
  return {
    message: "Launched new WireGuard instance",
    instanceId: launched?.InstanceId,
    state: launched?.State?.Name,
  };
}

/**
 * Handle stop instance operation
 * Terminates running instance and resets SSM parameter
 */
async function handleStop(): Promise<InstanceResponse> {
  const existing = await findManagedInstance();
  
  if (!existing) {
    return { message: "No managed instance found to terminate" };
  }

  if (existing.state === "shutting-down" || existing.state === "terminated") {
    return {
      message: "Instance already terminating/terminated",
      instanceId: existing.instanceId,
      state: existing.state,
    };
  }

  // Terminate instance
  await ec2.send(
    new TerminateInstancesCommand({ InstanceIds: [existing.instanceId] })
  );

  // Reset SSM parameter to PENDING
  if (PARAMETER_NAME) {
    await ssm.send(
      new PutParameterCommand({
        Name: PARAMETER_NAME,
        Value: "PENDING",
        Type: "SecureString",
        Overwrite: true,
      })
    );
  }

  return {
    message: "Terminating instance",
    instanceId: existing.instanceId,
    state: "shutting-down",
  };
}

/**
 * Handle config retrieval operation
 * Retrieves peer configuration from SSM Parameter Store
 */
async function handleConfig(): Promise<ConfigResponse> {
  if (!PARAMETER_NAME) {
    throw new Error("PARAMETER_NAME environment variable not set");
  }

  try {
    const parameter = await ssm.send(
      new GetParameterCommand({
        Name: PARAMETER_NAME,
        WithDecryption: true,
      })
    );

    return {
      parameterName: PARAMETER_NAME,
      peerConfig: parameter.Parameter?.Value,
      instanceName: INSTANCE_NAME,
    };
  } catch (error: any) {
    if (error.name === "ParameterNotFound" || error.code === "ParameterNotFound") {
      return {
        parameterName: PARAMETER_NAME,
        peerConfig: null,
        message: "Peer configuration not published",
      };
    }
    throw error;
  }
}

/**
 * Find managed WireGuard instance by tags
 */
async function findManagedInstance(): Promise<ManagedInstance | null> {
  if (!INSTANCE_TAG_KEY || !INSTANCE_TAG_VALUE) {
    console.warn("Instance tags not configured, cannot find managed instance");
    return null;
  }

  const filters = [
    { Name: `tag:${INSTANCE_TAG_KEY}`, Values: [INSTANCE_TAG_VALUE] },
    {
      Name: "instance-state-name",
      Values: ["pending", "running", "stopping", "stopped", "shutting-down"],
    },
  ];

  const reservations = await ec2.send(
    new DescribeInstancesCommand({ Filters: filters })
  );

  for (const reservation of reservations.Reservations || []) {
    for (const instance of reservation.Instances || []) {
      return {
        instanceId: instance.InstanceId!,
        state: instance.State?.Name ?? "unknown",
      };
    }
  }

  return null;
}
