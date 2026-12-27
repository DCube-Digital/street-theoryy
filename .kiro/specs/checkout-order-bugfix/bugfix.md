# Bugfix Specification: Checkout & Order Creation Failure

## Introduction

The checkout and order creation flow is failing when customers attempt to place their first order via WhatsApp. The Firestore transaction is being rejected with a permission-denied error specifically at the `counters/orders` document write operation.

## Bug Analysis

### Current Behavior (Defect)

1.1 WHEN a customer clicks "Place Order & Proceed to WhatsApp" on the checkout page THEN the system throws a Firestore permission-denied error with message: `Order creation write commit was denied by Firestore security rules on project "streettheoryy-01" at "commit:counters/orders+{lockId}+orders/{orderId}"`

1.2 WHEN the transaction attempts to create the `counters/orders` document for the first time (document does not exist) THEN Firestore rejects the write operation even though the rules allow `create` with `count == 1`

1.3 WHEN the error occurs THEN the customer sees a generic failure message and their order is not created, requiring them to retry the entire checkout process

### Expected Behavior (Correct)

2.1 WHEN a customer clicks "Place Order & Proceed to WhatsApp" with valid cart items and delivery address THEN the system SHALL successfully create a sequential order (ST-ORD-000001, ST-ORD-000002, etc.) in a single atomic transaction

2.2 WHEN the `counters/orders` document does not exist (first order ever) THEN the transaction SHALL successfully create it with `count: 1` and `updatedAt: serverTimestamp()`

2.3 WHEN the order is successfully created THEN the customer SHALL be redirected to the WhatsApp confirmation screen with their order details and the cart SHALL be cleared

2.4 WHEN the transaction includes idempotency checks THEN duplicate orders SHALL be prevented, and existing orders SHALL be returned gracefully without creating duplicates

### Unchanged Behavior (Regression Prevention)

3.1 WHEN an order is created with an idempotency key that already exists THEN the system SHALL CONTINUE TO return the existing order without creating a duplicate

3.2 WHEN product validation fails (out of stock, inactive product, etc.) THEN the system SHALL CONTINUE TO reject the order with a clear error message before any writes occur

3.3 WHEN the Firestore security rules validate order payloads THEN all field-level validations (prices, quantities, addresses, etc.) SHALL CONTINUE TO work as designed

3.4 WHEN orders are created successfully THEN the sequential order ID format ST-ORD-NNNNNN SHALL CONTINUE TO be used without gaps or collisions
