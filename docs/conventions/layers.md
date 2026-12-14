# Layers: endpoint → service → repository

Every feature in an app built on markaz follows the same three layers. Each layer talks only to the one below it.

| Layer          | Lives in                             | Does                                                                                         | Never does                           |
| -------------- | ------------------------------------ | -------------------------------------------------------------------------------------------- | ------------------------------------ |
| **Endpoint**   | `defineEndpoint` from `@markaz/core` | Parses input with a schema, checks the permission, calls one service function, returns data  | Business rules, SQL                  |
| **Service**    | `services/<feature>.ts` in the app   | Business rules: what is allowed, what changes, which events fire, what goes to the audit log | Reads the HTTP request, writes SQL   |
| **Repository** | `createRepository` from `@markaz/db` | Reads and writes rows, scoped to the tenant, with soft delete and optimistic locking         | Decides whether an action is allowed |

```ts
// endpoint
export const approveRequest = defineEndpoint({
  method: 'POST',
  path: '/requests/:id/approve',
  input: z.object({ note: z.string().max(500).optional() }),
  middleware: [requirePermission('request.approve')],
  handler: ({ params, input, state }) => requests.approve(state.actor, params.id, input.note),
});

// service
export async function approve(actor: Actor, id: string, note?: string) {
  const request = await repo.get(id); // throws notFound
  const next = machine.transition(request.status, 'approve', { actor }); // throws if not allowed
  return db.transaction(async (tx) => {
    const saved = await repo.with(tx).update(id, { status: next }, request.version);
    await audit.record(tx, {
      actor,
      action: 'request.approve',
      target: id,
      before: request,
      after: saved,
      note,
    });
    return saved;
  });
}
```

Why: business rules live in one place that both the web and the mobile API call, they can be tested without HTTP or a database, and permission and tenant checks can't be skipped by a new endpoint.
