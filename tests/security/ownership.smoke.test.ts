import Order from "../../dataLayer/schema/Order";
import {
  expectNoErrors,
  getErrorCode,
  graphQL,
  logInAsAdmin,
  logInAsCustomer,
  registerAndLogin,
  registerCustomer,
} from "../helpers/testClient";
import { seedOrder, seedProduct } from "../helpers/seed";

const MISSING_ID = "000000000000000000000000";

const CHANGE_PASSWORD_MUTATION = `
  mutation ChangePassword($input: ChangePassword) {
    changePassWord(input: $input)
  }
`;

const USER_QUERY = `
  query User($id: ID) {
    user(id: $id) {
      id
      email
    }
  }
`;

const USER_EMAIL_QUERY = `
  query UserEmail($id: ID) {
    userEmail(id: $id)
  }
`;

const DELETE_USER_MUTATION = `
  mutation DeleteUser($id: ID) {
    deleteUser(id: $id) {
      success
    }
  }
`;

const USER_ORDERS_QUERY = `
  query UserOrders($id: ID) {
    userOrders(id: $id) {
      id
      orderNumber
    }
  }
`;

const ORDER_BY_NUMBER_QUERY = `
  query OrderByNumber($orderNumber: String) {
    orderByNumber(orderNumber: $orderNumber) {
      id
      orderNumber
    }
  }
`;

const ADD_TO_WISH_LIST_MUTATION = `
  mutation AddToWishList($input: WishListInput) {
    addToWishList(input: $input) {
      id
      userId
      products {
        id
      }
    }
  }
`;

const WISH_LIST_BY_USER_QUERY = `
  query WishListByUserId($userId: ID) {
    wishListByUserId(userId: $userId) {
      id
      userId
      products {
        id
      }
    }
  }
`;

const CREATE_REVIEW_MUTATION = `
  mutation CreateReview($input: CreateReview) {
    createReview(input: $input) {
      id
      userId
      rating
      review
    }
  }
`;

const EDIT_REVIEW_MUTATION = `
  mutation EditReview($input: EditReview) {
    editReview(input: $input) {
      id
      rating
      review
    }
  }
`;

const DELETE_REVIEW_MUTATION = `
  mutation DeleteReview($id: ID) {
    deleteReview(id: $id) {
      success
    }
  }
`;

const PRODUCT_REVIEWS_QUERY = `
  query ProductReviews($id: ID) {
    productReviews(id: $id) {
      id
      rating
      review
    }
  }
`;

const LOG_IN_USER_MUTATION = `
  mutation LogInUser($input: LogInInput!) {
    logInUser(input: $input) {
      accessToken
      user {
        id
      }
    }
  }
`;

const GUEST_DENIED_CASES: Array<[string, string, Record<string, unknown>]> = [
  [
    "changePassWord",
    CHANGE_PASSWORD_MUTATION,
    {
      input: { id: MISSING_ID, currentPassword: "Password123!", newPassword: "NewPassword1!" },
    },
  ],
  ["user", USER_QUERY, { id: MISSING_ID }],
  ["userEmail", USER_EMAIL_QUERY, { id: MISSING_ID }],
  ["deleteUser", DELETE_USER_MUTATION, { id: MISSING_ID }],
  ["userOrders", USER_ORDERS_QUERY, { id: MISSING_ID }],
  ["orderByNumber", ORDER_BY_NUMBER_QUERY, { orderNumber: "ORD-MISSING" }],
  ["wishListByUserId", WISH_LIST_BY_USER_QUERY, { userId: MISSING_ID }],
  ["addToWishList", ADD_TO_WISH_LIST_MUTATION, { input: { userId: MISSING_ID, products: [] } }],
  [
    "createReview",
    CREATE_REVIEW_MUTATION,
    { input: { userId: MISSING_ID, productId: MISSING_ID, rating: 5, review: "Guest" } },
  ],
  ["editReview", EDIT_REVIEW_MUTATION, { input: { id: MISSING_ID, rating: 4, review: "Guest" } }],
  ["deleteReview", DELETE_REVIEW_MUTATION, { id: MISSING_ID }],
];

describe("ownership and IDOR security suite", () => {
  it("ignores a foreign id in changePassWord and changes only the caller's password", async () => {
    const victim = await registerCustomer({
      email: "owner.victim@example.com",
      password: "Password123!",
    });
    const attacker = await registerAndLogin({
      email: "owner.attacker@example.com",
      password: "Password123!",
    });

    const response = await graphQL({
      query: CHANGE_PASSWORD_MUTATION,
      variables: {
        input: {
          id: victim.id,
          currentPassword: "Password123!",
          newPassword: "AttackerNew1!",
        },
      },
      token: attacker.accessToken,
    });

    expectNoErrors(response);
    expect(response.body.data.changePassWord).toBe(true);

    const attackerNewLogin = await logInAsCustomer("owner.attacker@example.com", "AttackerNew1!");
    expect(attackerNewLogin.accessToken).toBeTruthy();

    const attackerOldLogin = await graphQL({
      query: LOG_IN_USER_MUTATION,
      variables: { input: { email: "owner.attacker@example.com", password: "Password123!" } },
    });
    expect(getErrorCode(attackerOldLogin)).toBe("BAD_CREDENTIALS");

    const victimOldLogin = await logInAsCustomer("owner.victim@example.com", "Password123!");
    expect(victimOldLogin.accessToken).toBeTruthy();

    const victimNewLogin = await graphQL({
      query: LOG_IN_USER_MUTATION,
      variables: { input: { email: "owner.victim@example.com", password: "AttackerNew1!" } },
    });
    expect(getErrorCode(victimNewLogin)).toBe("BAD_CREDENTIALS");
  });

  it("scopes user, userEmail, and deleteUser to self unless the caller is an admin", async () => {
    const victim = await registerAndLogin({ email: "owner.victim.profile@example.com" });
    const attacker = await registerAndLogin({ email: "owner.attacker.profile@example.com" });
    const admin = await logInAsAdmin();

    const crossUser = await graphQL({
      query: USER_QUERY,
      variables: { id: victim.userId },
      token: attacker.accessToken,
    });
    expect(getErrorCode(crossUser)).toBe("FORBIDDEN");

    const ownUser = await graphQL({
      query: USER_QUERY,
      variables: { id: attacker.userId },
      token: attacker.accessToken,
    });
    expectNoErrors(ownUser);
    expect(ownUser.body.data.user.id).toBe(attacker.userId);

    const omittedUser = await graphQL({
      query: USER_QUERY,
      token: attacker.accessToken,
    });
    expectNoErrors(omittedUser);
    expect(omittedUser.body.data.user.id).toBe(attacker.userId);

    const crossEmail = await graphQL({
      query: USER_EMAIL_QUERY,
      variables: { id: victim.userId },
      token: attacker.accessToken,
    });
    expect(getErrorCode(crossEmail)).toBe("FORBIDDEN");

    const ownEmail = await graphQL({
      query: USER_EMAIL_QUERY,
      variables: { id: attacker.userId },
      token: attacker.accessToken,
    });
    expectNoErrors(ownEmail);
    expect(ownEmail.body.data.userEmail).toBe("owner.attacker.profile@example.com");

    const crossDelete = await graphQL({
      query: DELETE_USER_MUTATION,
      variables: { id: victim.userId },
      token: attacker.accessToken,
    });
    expect(getErrorCode(crossDelete)).toBe("FORBIDDEN");

    const victimStillThere = await graphQL({
      query: USER_EMAIL_QUERY,
      variables: { id: victim.userId },
      token: victim.accessToken,
    });
    expectNoErrors(victimStillThere);
    expect(victimStillThere.body.data.userEmail).toBe("owner.victim.profile@example.com");

    const adminRead = await graphQL({
      query: USER_QUERY,
      variables: { id: victim.userId },
      token: admin.accessToken,
    });
    expectNoErrors(adminRead);
    expect(adminRead.body.data.user.id).toBe(victim.userId);

    const adminEmail = await graphQL({
      query: USER_EMAIL_QUERY,
      variables: { id: victim.userId },
      token: admin.accessToken,
    });
    expectNoErrors(adminEmail);
    expect(adminEmail.body.data.userEmail).toBe("owner.victim.profile@example.com");

    const adminDelete = await graphQL({
      query: DELETE_USER_MUTATION,
      variables: { id: victim.userId },
      token: admin.accessToken,
    });
    expectNoErrors(adminDelete);
    expect(adminDelete.body.data.deleteUser.success).toBe(true);

    const afterDelete = await graphQL({
      query: USER_EMAIL_QUERY,
      variables: { id: victim.userId },
      token: admin.accessToken,
    });
    expect(getErrorCode(afterDelete)).toBe("USER_NOT_FOUND");
  });

  it("allows a customer to delete their own account when the id is omitted", async () => {
    const customer = await registerAndLogin({ email: "owner.self.delete@example.com" });

    const response = await graphQL({
      query: DELETE_USER_MUTATION,
      token: customer.accessToken,
    });

    expectNoErrors(response);
    expect(response.body.data.deleteUser.success).toBe(true);

    const login = await graphQL({
      query: LOG_IN_USER_MUTATION,
      variables: {
        input: { email: "owner.self.delete@example.com", password: "Password123!" },
      },
    });
    expect(getErrorCode(login)).toBe("USER_NOT_FOUND");
  });

  it("scopes userOrders and orderByNumber to the owner, read-all admin, and non-guest orders", async () => {
    const owner = await registerAndLogin({ email: "owner.orders@example.com" });
    const other = await registerAndLogin({ email: "owner.orders.other@example.com" });
    const admin = await logInAsAdmin();
    const product = await seedProduct({ slug: "ownership-order-product" });
    const order = await seedOrder({
      userId: owner.userId,
      productId: product.id,
      orderNumber: "ORD-OWNERSHIP-OWN",
    });
    await Order.create({
      orderNumber: "ORD-OWNERSHIP-GUEST",
      email: "guest.order@example.com",
      status: "PENDING",
      subTotal: 20,
      tax: 2,
      total: 22,
      items: [
        {
          productId: product.id,
          color: "BLACK",
          quantity: 1,
          size: "M",
          unitPrice: 20,
        },
      ],
      shippingAddress: {
        label: "home",
        street: "1 Test Street",
        city: "Sydney",
        state: "NSW",
        postcode: "2000",
        country: "AU",
        setAsDefault: true,
      },
    });

    const ownerOrders = await graphQL({
      query: USER_ORDERS_QUERY,
      variables: { id: owner.userId },
      token: owner.accessToken,
    });
    expectNoErrors(ownerOrders);
    expect(ownerOrders.body.data.userOrders[0].id).toBe(order.id);

    const omittedOrders = await graphQL({
      query: USER_ORDERS_QUERY,
      token: owner.accessToken,
    });
    expectNoErrors(omittedOrders);
    expect(omittedOrders.body.data.userOrders[0].id).toBe(order.id);

    const otherOrders = await graphQL({
      query: USER_ORDERS_QUERY,
      variables: { id: owner.userId },
      token: other.accessToken,
    });
    expect(getErrorCode(otherOrders)).toBe("FORBIDDEN");

    const adminOrders = await graphQL({
      query: USER_ORDERS_QUERY,
      variables: { id: owner.userId },
      token: admin.accessToken,
    });
    expectNoErrors(adminOrders);
    expect(adminOrders.body.data.userOrders[0].id).toBe(order.id);

    const ownerLookup = await graphQL({
      query: ORDER_BY_NUMBER_QUERY,
      variables: { orderNumber: "ORD-OWNERSHIP-OWN" },
      token: owner.accessToken,
    });
    expectNoErrors(ownerLookup);
    expect(ownerLookup.body.data.orderByNumber.id).toBe(order.id);

    const otherLookup = await graphQL({
      query: ORDER_BY_NUMBER_QUERY,
      variables: { orderNumber: "ORD-OWNERSHIP-OWN" },
      token: other.accessToken,
    });
    expect(getErrorCode(otherLookup)).toBe("FORBIDDEN");

    const ownerGuestLookup = await graphQL({
      query: ORDER_BY_NUMBER_QUERY,
      variables: { orderNumber: "ORD-OWNERSHIP-GUEST" },
      token: owner.accessToken,
    });
    expect(getErrorCode(ownerGuestLookup)).toBe("FORBIDDEN");

    const adminGuestLookup = await graphQL({
      query: ORDER_BY_NUMBER_QUERY,
      variables: { orderNumber: "ORD-OWNERSHIP-GUEST" },
      token: admin.accessToken,
    });
    expectNoErrors(adminGuestLookup);
    expect(adminGuestLookup.body.data.orderByNumber.orderNumber).toBe("ORD-OWNERSHIP-GUEST");

    const missingLookup = await graphQL({
      query: ORDER_BY_NUMBER_QUERY,
      variables: { orderNumber: "ORD-OWNERSHIP-MISSING" },
      token: owner.accessToken,
    });
    expect(getErrorCode(missingLookup)).toBe("INPUT_ERROR");
  });

  it("scopes wishlist reads and writes to the signed in customer", async () => {
    const owner = await registerAndLogin({ email: "owner.wishlist@example.com" });
    const other = await registerAndLogin({ email: "owner.wishlist.other@example.com" });
    const product = await seedProduct({ slug: "ownership-wish-one" });
    const otherProduct = await seedProduct({ slug: "ownership-wish-two" });

    const addOwner = await graphQL({
      query: ADD_TO_WISH_LIST_MUTATION,
      variables: {
        input: { userId: owner.userId, products: [{ id: product.id }] },
      },
      token: owner.accessToken,
    });
    expectNoErrors(addOwner);
    expect(addOwner.body.data.addToWishList.userId).toBe(owner.userId);

    const spoofedAdd = await graphQL({
      query: ADD_TO_WISH_LIST_MUTATION,
      variables: {
        input: { userId: owner.userId, products: [{ id: otherProduct.id }] },
      },
      token: other.accessToken,
    });
    expectNoErrors(spoofedAdd);
    expect(spoofedAdd.body.data.addToWishList.userId).toBe(other.userId);

    const ownerList = await graphQL({
      query: WISH_LIST_BY_USER_QUERY,
      token: owner.accessToken,
    });
    expectNoErrors(ownerList);
    expect(ownerList.body.data.wishListByUserId.userId).toBe(owner.userId);
    expect(ownerList.body.data.wishListByUserId.products).toHaveLength(1);
    expect(ownerList.body.data.wishListByUserId.products[0].id).toBe(product.id);

    const otherList = await graphQL({
      query: WISH_LIST_BY_USER_QUERY,
      token: other.accessToken,
    });
    expectNoErrors(otherList);
    expect(otherList.body.data.wishListByUserId.userId).toBe(other.userId);
    expect(otherList.body.data.wishListByUserId.products).toHaveLength(1);
    expect(otherList.body.data.wishListByUserId.products[0].id).toBe(otherProduct.id);

    const crossList = await graphQL({
      query: WISH_LIST_BY_USER_QUERY,
      variables: { userId: owner.userId },
      token: other.accessToken,
    });
    expect(getErrorCode(crossList)).toBe("FORBIDDEN");
  });

  it("stores review author from auth, blocks non-owner edits/deletes, and lets an admin delete", async () => {
    const author = await registerAndLogin({ email: "owner.review@example.com" });
    const other = await registerAndLogin({ email: "owner.review.other@example.com" });
    const admin = await logInAsAdmin();
    const product = await seedProduct({ slug: "ownership-review-product" });

    const createResponse = await graphQL({
      query: CREATE_REVIEW_MUTATION,
      variables: {
        input: {
          userId: other.userId,
          productId: product.id,
          rating: 5,
          review: "Owner review.",
        },
      },
      token: author.accessToken,
    });
    expectNoErrors(createResponse);
    expect(createResponse.body.data.createReview.userId).toBe(author.userId);
    const reviewId = createResponse.body.data.createReview.id;

    const otherEdit = await graphQL({
      query: EDIT_REVIEW_MUTATION,
      variables: { input: { id: reviewId, rating: 1, review: "Hijacked." } },
      token: other.accessToken,
    });
    expect(getErrorCode(otherEdit)).toBe("FORBIDDEN");

    const ownerEdit = await graphQL({
      query: EDIT_REVIEW_MUTATION,
      variables: { input: { id: reviewId, rating: 4, review: "Updated by owner." } },
      token: author.accessToken,
    });
    expectNoErrors(ownerEdit);

    const otherDelete = await graphQL({
      query: DELETE_REVIEW_MUTATION,
      variables: { id: reviewId },
      token: other.accessToken,
    });
    expect(getErrorCode(otherDelete)).toBe("FORBIDDEN");

    const stillThere = await graphQL({
      query: PRODUCT_REVIEWS_QUERY,
      variables: { id: product.id },
    });
    expectNoErrors(stillThere);
    expect(stillThere.body.data.productReviews).toHaveLength(1);
    expect(stillThere.body.data.productReviews[0].rating).toBe(4);
    expect(stillThere.body.data.productReviews[0].review).toBe("Updated by owner.");

    const adminDelete = await graphQL({
      query: DELETE_REVIEW_MUTATION,
      variables: { id: reviewId },
      token: admin.accessToken,
    });
    expectNoErrors(adminDelete);
    expect(adminDelete.body.data.deleteReview.success).toBe(true);

    const afterDelete = await graphQL({
      query: PRODUCT_REVIEWS_QUERY,
      variables: { id: product.id },
    });
    expectNoErrors(afterDelete);
    expect(afterDelete.body.data.productReviews).toHaveLength(0);
  });

  it.each(GUEST_DENIED_CASES)(
    "rejects a guest calling %s with NOT_AUTHENTICATED",
    async (_name, query, variables) => {
      const response = await graphQL({ query, variables });

      expect(getErrorCode(response)).toBe("NOT_AUTHENTICATED");
    },
  );
});
