export const GET_VENDOR_ORDERS_QUERY = `
  query GetVendorOrders(
    $first: Int!
    $after: String
    $search: String
    $status: String
    $datePreset: String
    $dateFrom: Date
    $dateTo: Date
  ) {
    vendorOrderSummary(
      status: $status
      datePreset: $datePreset
      dateFrom: $dateFrom
      dateTo: $dateTo
    ) {
      totalOrders
      newOrders
      acceptedOrders
      preparing
      ready
      outForDelivery
      delivered
      canceled
      modified
    }
    vendorOrders(
      first: $first
      after: $after
      search: $search
      status: $status
      dateFrom: $dateFrom
      dateTo: $dateTo
    ) {
      edges {
        node {
          id
          invoiceNumber

          customerPaymentStatus

          paidAmount

          paymentReceivedAt

          paymentMethod
          orderNumber
          status
          hasPendingVendorAdjustment
          pendingVendorAdjustment {
            id
            status
            createdOn
          }
          latestVendorAdjustment {
            id
            status
            createdOn
          }
          pendingModificationRequest {
            id
            status
            createdOn
          }
          latestModificationRequest {
            id
            status
            createdOn
            resolvedOn
          }
          createdOn
          eventTime
          customerName
          customerType
          eventName
          personCount
          eventDate
          availableActions
          statuses {
            status
            createdOn
          }
          pricing {
            subtotal
            taxAmount
            deliveryFee
            addOnsTotal
            tipAmount
            grandTotal
          }
        }
      }
      pageInfo {
        hasNextPage
        hasPreviousPage
        startCursor
        endCursor
      }
      totalCount
    }
  }
`;

export const GET_VENDOR_UPCOMING_ORDERS_QUERY = `
  query GetVendorUpcomingOrders($hours: Int = 4, $first: Int!, $after: String) {
    vendorUpcomingOrders(hours: $hours, first: $first, after: $after) {
      edges {
        node {
          id
          invoiceNumber

          customerPaymentStatus

          paidAmount

          paymentReceivedAt

          paymentMethod
          orderNumber
          status
          hasPendingVendorAdjustment
          pendingVendorAdjustment {
            id
            status
            createdOn
          }
          latestVendorAdjustment {
            id
            status
            createdOn
          }
          pendingModificationRequest {
            id
            status
            createdOn
          }
          latestModificationRequest {
            id
            status
            createdOn
            resolvedOn
          }
          createdOn
          eventTime
          customerName
          customerType
          eventName
          guestCount
          personCount
          eventDate
          deliveryDate
          deliveryWindow
          deliveryAddress
          deliveryAddressStr
          deliveryCity
          deliveryPostalCode
          availableActions
          statuses {
            status
            createdOn
          }
          pricing {
            subtotal
            taxAmount
            deliveryFee
            addOnsTotal
            tipAmount
            grandTotal
          }
          finalPrice
          invoiceRevision
        }
      }
      pageInfo {
        hasNextPage
        hasPreviousPage
        startCursor
        endCursor
      }
      totalCount
    }
  }
`;

export const GET_VENDOR_ORDER_DETAIL_QUERY = `
  query GetVendorOrderDetail($orderId: ID!) {
    vendorOrder(id: $orderId) {
      id
      invoiceNumber

      customerPaymentStatus

      paidAmount

      paymentReceivedAt

      paymentMethod
      orderNumber
      status
      hasPendingVendorAdjustment
      pendingVendorAdjustment {
        id
        status
        createdOn
        vendorNote
        reason
        proposedEventDate
        proposedDeliveryWindowStart
        proposedGuestCount
        proposedAddressLine1
        proposedAddressLine2
        proposedCity
        proposedPostalCode
        oldTotal
        newTotal
        createdOn
      }
      latestVendorAdjustment {
        id
        status
        createdOn
        vendorNote
        reason
        proposedEventDate
        proposedDeliveryWindowStart
        proposedGuestCount
        proposedAddressLine1
        proposedAddressLine2
        proposedCity
        proposedPostalCode
        oldTotal
        newTotal
        createdOn
      }
      availableActions
      statuses {
        status
        createdOn
      }
      pendingModificationRequest {
        id
        status
        createdOn
      }
      latestModificationRequest {
        id
        status
        createdOn
        resolvedOn
      }
      email
      phone
      eventDate
      eventTime
      personCount
      finalPrice
      invoiceRevision
      customerName
      eventName
      deliveryAddress
      deliverySuite
      deliveryCity
      deliveryPostalCode
      deliveryAddressStr
      delivery {
        address
        city
        status
        scheduledAt
        deliveredAt
      }
      orderNotes
      pendingModificationRequest {
        id
        status
        createdOn
        reason
        vendorNote
        oldTotal
        newTotal
        priceDelta
        requiresAdditionalPayment
        refundableAmount
        expiresOn
        createdOn
        currentSnapshot {
          eventDate
          eventTime
          personCount
          deliveryAddress {
            addressLine1
            addressLine2
            city
            postalCode
          }
        }
        proposedSnapshot {
          eventDate
          eventTime
          personCount
          deliveryAddress {
            addressLine1
            addressLine2
            city
            postalCode
          }
        }
      }
      tableware {
        napkins
        utensils
        platesBowls
        instructions
      }
      pricing {
        subtotal
        taxRate
        taxAmount
        deliveryFee
        addOnsTotal
        tipAmount
        discountAmount
        serviceFee
        grandTotal
        amountPaid
        amountDue
      }
      items {
        id
        productId
        productName
        personCount
        addOnType
        pricingType
        unitPrice
        quantity
        serves
        lineSubtotal
        lineTax
        lineTotal
        selectedOptions
        selectedAddons {
          name
          unitPrice
          quantity
          totalPrice
        }
        product {
          id
          name
          description
          coverImage {
            id
            fileUrl
          }
          menuItems {
            edges {
              node {
                id
                title
                description
                allergens {
                  id
                  name
                  slug
                }
              }
            }
          }
        }
      }
    }
  }
`;

export const GET_VENDOR_ORDER_MODIFICATION_REQUESTS_QUERY = `
  query GetVendorOrderModificationRequests($orderId: ID!) {
    vendorOrderModificationRequests(orderId: $orderId) {
      id
      status
      reason
      customerNote
      rejectionReason
      vendorNote
      customerResponse
      requestedBy
      createdOn
      resolvedOn
      oldTotal
      newTotal
      priceDelta
      appliedInvoiceRevision
      outstandingGap
      paymentExpiresAt
      paymentAdjustmentState
      requiresCustomerReauthorization
      appliedAt
      canApprove
      canReject
      eligibilityReason
      requiresAdditionalPayment
      refundableAmount
      currentSnapshot {
        eventDate
        eventTime
        personCount
        deliveryAddress {
          addressLine1
          addressLine2
          city
          postalCode
        }
        orderNotes
      }
      proposedSnapshot {
        eventDate
        eventTime
        personCount
        deliveryAddress {
          addressLine1
          addressLine2
          city
          postalCode
        }
        orderNotes
      }
    }
  }
`;

export const GET_VENDOR_ORDER_DETAIL_WITH_CUSTOMER_TYPE_QUERY =
  GET_VENDOR_ORDER_DETAIL_QUERY.replace(
    "      customerName\n",
    "      customerName\n      customerType\n",
  );

export const GET_VENDOR_ORDER_DETAIL_ENRICHED_QUERY =
  GET_VENDOR_ORDER_DETAIL_QUERY.replace(
    "      customerName\n",
    "      customerName\n      customerType\n      corporateName\n      organizationNumber\n      invoiceReference\n",
  );

export const APPROVE_ORDER_MODIFICATION_REQUEST_MUTATION = `
  mutation ApproveOrderModificationRequest($requestId: ID!, $note: String, $expectedInvoiceRevision:Int!, $idempotencyKey:String!) {
    approveOrderModificationRequest(requestId: $requestId, note: $note, expectedInvoiceRevision:$expectedInvoiceRevision, idempotencyKey:$idempotencyKey) {
      success
      message
      order {
        id
        status
        eventDate
        eventTime
        personCount
        finalPrice
        invoiceRevision
      }
      request {
        id
        status
        resolvedOn
        appliedInvoiceRevision
      }
    }
  }
`;

export const REJECT_ORDER_MODIFICATION_REQUEST_MUTATION = `
  mutation RejectOrderModificationRequest($requestId: ID!, $reason: String!, $expectedInvoiceRevision:Int!, $idempotencyKey:String!) {
    rejectOrderModificationRequest(requestId: $requestId, reason: $reason, expectedInvoiceRevision:$expectedInvoiceRevision, idempotencyKey:$idempotencyKey) {
      success
      message
      request {
        id
        status
        rejectionReason
        resolvedOn
      }
    }
  }
`;

export const CREATE_VENDOR_ORDER_ADJUSTMENT_MUTATION = `
  mutation CreateVendorOrderAdjustment($input: VendorOrderAdjustmentInput!) {
    createVendorOrderAdjustment(input: $input) {
      success
      message
      errors {
        field
        message
        code
      }
      adjustment {
        id
        status
        createdOn
        includedDishReplacements {
          orderItemId
          quantity
          removedMenuItem {
            id
            title
            description
          }
          replacementMenu { id name }
          replacementMenuItem {
            id
            title
            description
          }
        }
      }
    }
  }
`;

export const SEARCH_VENDOR_ADJUSTMENT_ITEMS_QUERY = `
  query SearchVendorAdjustmentItems($search: String!, $first: Int = 10) {
    vendorAdjustmentItems(search: $search, first: $first) {
      edges {
        node {
          id
          name
          description
          priceWithTax
          coverImage {
            fileUrl
            fileId
          }
        }
      }
    }
  }
`;

export const SEARCH_VENDOR_ADJUSTMENT_ITEMS_BASIC_QUERY = `
  query SearchVendorAdjustmentItems($search: String!, $first: Int = 10) {
    vendorAdjustmentItems(search: $search, first: $first) {
      edges {
        node {
          id
          name
          description
          priceWithTax
        }
      }
    }
  }
`;

export const UPDATE_VENDOR_ORDER_STATUS_MUTATION = `
  mutation UpdateOrderStatus($id: ID!, $status: String!, $note: String) {
    updateVendorOrderStatus(id: $id, status: $status, note: $note) {
      success
      message
      order {
        id
        status
        fulfillmentStatus
        acceptedAt
      }
    }
  }
`;

export const GET_VENDOR_CUSTOMER_ORDER_HISTORY_QUERY = `
  query GetVendorCustomerOrderHistory($orderId: ID, $customerId: ID) {
    vendorCustomerOrderHistory(orderId: $orderId, customerId: $customerId) {
      id
      orderNumber
      status
      statusLabel
      statusTone
      deliveryDate
      placedAt
      guestCount
      finalPrice
      invoiceRevision
      eventName
      pricing {
        grandTotal
      }
      clientOrder {
        edges {
          node {
            id
            items {
              id
              productName
              personCount
              addOnType
              pricingType
              quantity
              selectedAddons {
                name
                unitPrice
                quantity
                totalPrice
              }
            }
          }
        }
      }
    }
  }
`;
