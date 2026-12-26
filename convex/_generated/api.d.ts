/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as auth from "../auth.js";
import type * as governance from "../governance.js";
import type * as lib_authPolicy from "../lib/authPolicy.js";
import type * as lib_defaultRules from "../lib/defaultRules.js";
import type * as lib_ontologyMapping from "../lib/ontologyMapping.js";
import type * as lib_provTypes from "../lib/provTypes.js";
import type * as lib_pyledgerSeed from "../lib/pyledgerSeed.js";
import type * as lib_rdfExport from "../lib/rdfExport.js";
import type * as lib_ruleEngine from "../lib/ruleEngine.js";
import type * as lib_ruleValidation from "../lib/ruleValidation.js";
import type * as rules from "../rules.js";
import type * as seed from "../seed.js";
import type * as showcase from "../showcase.js";
import type * as users from "../users.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  auth: typeof auth;
  governance: typeof governance;
  "lib/authPolicy": typeof lib_authPolicy;
  "lib/defaultRules": typeof lib_defaultRules;
  "lib/ontologyMapping": typeof lib_ontologyMapping;
  "lib/provTypes": typeof lib_provTypes;
  "lib/pyledgerSeed": typeof lib_pyledgerSeed;
  "lib/rdfExport": typeof lib_rdfExport;
  "lib/ruleEngine": typeof lib_ruleEngine;
  "lib/ruleValidation": typeof lib_ruleValidation;
  rules: typeof rules;
  seed: typeof seed;
  showcase: typeof showcase;
  users: typeof users;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  auth: import("@convex-dev/auth/_generated/component.js").ComponentApi<"auth">;
  authGithub: import("@convex-dev/auth/components/github/_generated/component.js").ComponentApi<"authGithub">;
  rateLimiter: import("@convex-dev/rate-limiter/_generated/component.js").ComponentApi<"rateLimiter">;
};
