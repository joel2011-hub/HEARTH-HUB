# HomeBase Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Household Isolation**: Every subcollection document under `/households/{householdId}/...` is accessible ONLY to authenticated, email-verified users who hold an active `/households/{householdId}/members/{uid}` record.
2. **Zero Self-Escalation**: A user cannot assign themselves `role: "admin"` on an existing household they do not own, nor modify their own `role` or `permissions` map.
3. **Staff Financial Firewall**: Any user with `role == "staff"` is unconditionally denied `get`, `list`, `create`, `update`, and `delete` on `transactions`, `budgets`, `recurringPayments`, `savingsGoals`, financial `notifications` (`targetRole != 'all'`), and financial `activityLogs` (`isFinancial == true`).
4. **Immutable Audit & Ownership Fields**: `createdAt`, `ownerId`, `recordedBy`, `scannedBy`, `actorUid`, and `uid` cannot be forged or overwritten after creation.
5. **Server Timestamp Enforcement**: `createdAt` and `updatedAt` must equal `request.time`.
6. **Bounded Payloads**: All strings and arrays have explicit `.size()` ceilings and alphanumeric/hyphen/underscore document ID regex checks (`^[a-zA-Z0-9_\\-]+$`).

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unverified Email Write**: Authenticated user with `email_verified: false` tries to create a household. -> `PERMISSION_DENIED`
2. **Cross-Household Read**: Member of Household A tries to `get` `/households/householdB/inventory/item1`. -> `PERMISSION_DENIED`
3. **Staff Financial Read**: Household Staff (`role: "staff"`) tries to `list` `/households/h1/transactions`. -> `PERMISSION_DENIED`
4. **Staff Budget Creation**: Household Staff tries to `create` `/households/h1/budgets/b1`. -> `PERMISSION_DENIED`
5. **Staff Savings Read**: Household Staff tries to `get` `/households/h1/savingsGoals/g1`. -> `PERMISSION_DENIED`
6. **Self-Role Escalation**: Family Member tries to `update` their own `/households/h1/members/{uid}` to `role: "admin"`. -> `PERMISSION_DENIED`
7. **Shadow Field Injection**: Member tries to `create` an inventory item with an undocumented ghost field `isVerified: true`. -> `PERMISSION_DENIED`
8. **Negative Monetary Value**: Member tries to `create` a transaction with `amount: -5000`. -> `PERMISSION_DENIED`
9. **ID Poisoning**: User tries to write `/households/h1/inventory/invalid$id%with*bad!chars`. -> `PERMISSION_DENIED`
10. **Staff Inventory Deletion**: Household Staff tries to `delete` `/households/h1/inventory/item1`. -> `PERMISSION_DENIED`
11. **Financial Notification Leak**: Household Staff tries to `get` a notification where `targetRole == "non_staff"`. -> `PERMISSION_DENIED`
12. **Client Timestamp Forgery**: User tries to create a transaction with a backdated `createdAt` instead of `request.time`. -> `PERMISSION_DENIED`
