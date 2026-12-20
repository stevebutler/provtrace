import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import {
  activityTypeValidator,
  agentTypeValidator,
  entityTypeValidator,
  provRelationTypeValidator,
  ruleCheckValidator,
  ruleFilterValidator,
  ruleRevisionActionValidator,
  ruleSeverityValidator,
  ruleStatusValidator,
} from "./lib/provTypes";

export default defineSchema({
  users: defineTable({
    githubLogin: v.string(),
    name: v.optional(v.string()),
    email: v.optional(v.string()),
    emailVerified: v.boolean(),
    avatarUrl: v.optional(v.string()),
    createdAt: v.string(),
    lastSignedInAt: v.string(),
  }).index("by_email", ["email"]),

  workspaces: defineTable({
    slug: v.string(),
    name: v.string(),
    description: v.optional(v.string()),
    isPublicShowcase: v.boolean(),
    ownerId: v.optional(v.id("users")),
    createdAt: v.string(),
    updatedAt: v.string(),
  })
    .index("by_slug", ["slug"])
    .index("by_owner", ["ownerId"])
    .index("by_public_showcase", ["isPublicShowcase"]),

  provEntities: defineTable({
    workspaceId: v.id("workspaces"),
    nodeId: v.string(),
    entityType: entityTypeValidator,
    label: v.string(),
    source: v.string(),
    createdAt: v.optional(v.string()),
    attributes: v.record(v.string(), v.any()),
  })
    .index("by_workspace", ["workspaceId"])
    .index("by_workspace_node", ["workspaceId", "nodeId"])
    .index("by_workspace_type", ["workspaceId", "entityType"]),

  provActivities: defineTable({
    workspaceId: v.id("workspaces"),
    nodeId: v.string(),
    activityType: activityTypeValidator,
    label: v.string(),
    source: v.string(),
    startedAt: v.optional(v.string()),
    endedAt: v.optional(v.string()),
    attributes: v.record(v.string(), v.any()),
  })
    .index("by_workspace", ["workspaceId"])
    .index("by_workspace_node", ["workspaceId", "nodeId"])
    .index("by_workspace_type", ["workspaceId", "activityType"]),

  provAgents: defineTable({
    workspaceId: v.id("workspaces"),
    nodeId: v.string(),
    agentType: agentTypeValidator,
    label: v.string(),
    attributes: v.record(v.string(), v.any()),
  })
    .index("by_workspace", ["workspaceId"])
    .index("by_workspace_node", ["workspaceId", "nodeId"]),

  provRelations: defineTable({
    workspaceId: v.id("workspaces"),
    relationType: provRelationTypeValidator,
    subjectId: v.string(),
    objectId: v.string(),
    role: v.optional(v.string()),
    attributes: v.record(v.string(), v.any()),
  })
    .index("by_workspace", ["workspaceId"])
    .index("by_workspace_subject", ["workspaceId", "subjectId"])
    .index("by_workspace_object", ["workspaceId", "objectId"])
    .index("by_workspace_type", ["workspaceId", "relationType"]),

  governanceRules: defineTable({
    workspaceId: v.id("workspaces"),
    code: v.string(),
    name: v.string(),
    category: v.string(),
    description: v.string(),
    severity: ruleSeverityValidator,
    status: ruleStatusValidator,
    version: v.number(),
    target: v.string(),
    where: v.array(ruleFilterValidator),
    matchMode: v.union(v.literal("all"), v.literal("any")),
    must: v.array(ruleCheckValidator),
    updatedBy: v.optional(v.id("users")),
    updatedAt: v.string(),
  })
    .index("by_workspace", ["workspaceId"])
    .index("by_workspace_code", ["workspaceId", "code"])
    .index("by_workspace_status", ["workspaceId", "status"]),

  ruleRevisions: defineTable({
    workspaceId: v.id("workspaces"),
    ruleCode: v.string(),
    action: ruleRevisionActionValidator,
    version: v.number(),
    actorLogin: v.string(),
    activityNodeId: v.string(),
    summary: v.string(),
    createdAt: v.string(),
  })
    .index("by_workspace", ["workspaceId"])
    .index("by_workspace_code", ["workspaceId", "ruleCode"])
    .index("by_workspace_created", ["workspaceId", "createdAt"]),

  feedback: defineTable({
    userId: v.id("users"),
    userEmail: v.optional(v.string()),
    githubLogin: v.string(),
    workspaceId: v.optional(v.id("workspaces")),
    category: v.union(
      v.literal("bug"),
      v.literal("idea"),
      v.literal("ux"),
      v.literal("governance"),
    ),
    message: v.string(),
    createdAt: v.string(),
  })
    .index("by_user", ["userId"])
    .index("by_created", ["createdAt"]),
});
