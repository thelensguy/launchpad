// Run with: npx ts-node scripts/create-table.ts
// Creates the single-table-design `launchpad` table in DynamoDB Local.

import {
  DynamoDBClient,
  CreateTableCommand,
  DescribeTableCommand,
} from '@aws-sdk/client-dynamodb';

const client = new DynamoDBClient({
  endpoint: 'http://localhost:8000',
  region: 'us-west-2',
  credentials: { accessKeyId: 'local', secretAccessKey: 'local' },
});

const TABLE = 'launchpad';

async function main() {
  try {
    await client.send(new DescribeTableCommand({ TableName: TABLE }));
    console.log(`Table "${TABLE}" already exists. Nothing to do.`);
    return;
  } catch (err: any) {
    if (err.name !== 'ResourceNotFoundException') throw err;
  }

  await client.send(
    new CreateTableCommand({
      TableName: TABLE,
      AttributeDefinitions: [
        { AttributeName: 'PK', AttributeType: 'S' },
        { AttributeName: 'SK', AttributeType: 'S' },
      ],
      KeySchema: [
        { AttributeName: 'PK', KeyType: 'HASH' },
        { AttributeName: 'SK', KeyType: 'RANGE' },
      ],
      BillingMode: 'PAY_PER_REQUEST',
    }),
  );

  console.log(`Created table "${TABLE}".`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
