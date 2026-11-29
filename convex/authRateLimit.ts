
// import { mutation } from "./_generated/server";
// import { v } from "convex/values";
// import { rateLimiter } from "./rateLimiter";

// export const checkLoginLimit = mutation({
//   args: {
//     ip: v.string(),
//     email: v.string(),
//   },

//   handler: async (ctx, args) => {
//     const ipResult = await rateLimiter.limit(
//       ctx,
//       "loginByIp",
//       { key: args.ip }
//     );

//     if (!ipResult.ok) {
//       return {
//         allowed: false,
//         retryAt: ipResult.retryAt,
//       };
//     }

//     const emailResult = await rateLimiter.limit(
//       ctx,
//       "loginByEmail",
//       { key: args.email }
//     );

//     if (!emailResult.ok) {
//       return {
//         allowed: false,
//         retryAt: emailResult.retryAt,
//       };
//     }

//     return {
//       allowed: true,
//       retryAt: null,
//     };
//   },
// });



import { mutation } from "./_generated/server";
import { v } from "convex/values";
import { rateLimiter } from "./rateLimiter";

export const checkLoginLimit = mutation({
  args: {
    ip: v.string(),
    email: v.string(),
  },

  handler: async (ctx, args) => {
    const ipResult = await rateLimiter.limit(
      ctx,
      "loginByIp",
      { key: args.ip }
    );

    if (!ipResult.ok) {
      return {
        allowed: false,
        retryAfter: ipResult.retryAfter,
      };
    }

    const emailResult = await rateLimiter.limit(
      ctx,
      "loginByEmail",
      { key: args.email }
    );

    if (!emailResult.ok) {
      return {
        allowed: false,
        retryAfter: emailResult.retryAfter,
      };
    }

    return {
      allowed: true,
      retryAfter: 0,
    };
  },
});