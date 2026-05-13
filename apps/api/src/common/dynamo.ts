import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';

const isLocal = !!process.env.DYNAMODB_ENDPOINT;

const client = new DynamoDBClient({
  region: process.env.AWS_REGION ?? 'us-west-2',
  ...(isLocal && {
    endpoint: process.env.DYNAMODB_ENDPOINT,
    credentials: { accessKeyId: 'local', secretAccessKey: 'local' },
  }),
});

export const ddb = DynamoDBDocumentClient.from(client);
export const TABLE_NAME = process.env.DYNAMODB_TABLE ?? 'launchpad';

export const DEFAULT_USER = 'default';

// userPK defaults to 'default' — single-user mode for v1.
// When auth is added, pass the real user ID here.
export const userPK = (userId: string = DEFAULT_USER) => `USER#${userId}`;
export const topicSK = (slug: string) => `TOPIC#${slug}`;
export const moduleSK = (topicSlug: string) => `MODULE#${topicSlug}`;
export const problemSK = (topicSlug: string, n: number) => `PROBLEM#${topicSlug}#${n}`;
export const submissionSK = (id: string) => `SUBMISSION#${id}`;
export const edgeSK = (from: string, to: string) => `EDGE#${from}#${to}`;
