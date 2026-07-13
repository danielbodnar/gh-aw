import { AST_NODE_TYPES, ESLintUtils, TSESTree } from "@typescript-eslint/utils";
import { buildTryCatchSuggestion, isDeferredCallback, SAFE_WRAPPABLE_STATEMENT_TYPES } from "./try-catch-rule-utils";

const createRule = ESLintUtils.RuleCreator(name => `https://github.com/github/gh-aw/tree/main/eslint-factory#${name}`);

// Statement node types that can be directly wrapped in a try/catch block.
const WRAPPABLE_STATEMENT_TYPES = new Set<AST_NODE_TYPES>([...SAFE_WRAPPABLE_STATEMENT_TYPES, AST_NODE_TYPES.VariableDeclaration, AST_NODE_TYPES.ThrowStatement]);

/**
 * Returns true when the first argument of `new URL(...)` is a static string literal
 * (or a template literal with no substitutions), meaning the URL is compile-time-known
 * and cannot throw at runtime from bad input.
 */
function isStaticStringArgument(arg: TSESTree.Node): boolean {
  if (arg.type === AST_NODE_TYPES.Literal && typeof arg.value === "string") {
    return true;
  }
  if (arg.type === AST_NODE_TYPES.TemplateLiteral && arg.expressions.length === 0) {
    return true;
  }
  return false;
}

export const requireNewUrlTryCatchRule = createRule({
  name: "require-new-url-try-catch",
  meta: {
    type: "problem",
    hasSuggestions: true,
    docs: {
      description:
        "Require new URL(dynamicValue) constructor calls in actions/setup/js scripts to be wrapped in try/catch. " +
        "new URL() throws a TypeError when its first argument is not a valid absolute URL and no valid base URL is provided. " +
        "Dynamic inputs such as environment variables, config values, or function parameters can be malformed at runtime, " +
        "which causes an unhandled crash in the action with a generic TypeError instead of a descriptive error message.",
    },
    schema: [],
    messages: {
      requireTryCatch:
        "Wrap new URL({{arg}}) in try/catch — the URL constructor throws TypeError on malformed input " +
        "and will crash the action if the value comes from an environment variable, config, or external source.",
      wrapInTryCatch: "Wrap in try { ... } catch { ... } and re-throw with { cause: err } to preserve context.",
    },
  },
  defaultOptions: [],
  create(context) {
    const sourceCode = context.sourceCode;

    function isInsideTryBlock(node: TSESTree.Node): boolean {
      const ancestors = sourceCode.getAncestors(node);
      let crossedDeferredBoundary = false;

      for (let i = ancestors.length - 1; i >= 0; i--) {
        const ancestor = ancestors[i];

        if (isDeferredCallback(ancestor)) {
          crossedDeferredBoundary = true;
        }

        if (ancestor.type === AST_NODE_TYPES.TryStatement && !crossedDeferredBoundary && ancestor.handler != null) {
          const block = ancestor.block;
          if (node.range[0] >= block.range[0] && node.range[1] <= block.range[1]) {
            return true;
          }
        }
      }

      return false;
    }

    function findEnclosingStatement(node: TSESTree.Node): TSESTree.Statement | null {
      const ancestors = sourceCode.getAncestors(node);
      for (let i = ancestors.length - 1; i >= 0; i--) {
        const ancestor = ancestors[i];
        if (WRAPPABLE_STATEMENT_TYPES.has(ancestor.type)) {
          return ancestor as TSESTree.Statement;
        }
      }
      return null;
    }

    return {
      NewExpression(node: TSESTree.NewExpression) {
        // Must be `new URL(...)`
        if (node.callee.type !== AST_NODE_TYPES.Identifier || node.callee.name !== "URL") {
          return;
        }

        // Must have at least one argument
        if (node.arguments.length === 0) {
          return;
        }

        const firstArg = node.arguments[0];

        // Skip SpreadElement — can't statically analyze
        if (firstArg.type === AST_NODE_TYPES.SpreadElement) {
          return;
        }

        const firstArgIsStatic = isStaticStringArgument(firstArg);

        // Two-argument form: new URL(input, base)
        if (node.arguments.length >= 2) {
          const secondArg = node.arguments[1];
          if (secondArg.type === AST_NODE_TYPES.SpreadElement) {
            // Can't analyze; skip for safety
            return;
          }
          const secondArgIsStatic = isStaticStringArgument(secondArg);
          // Both args are compile-time constants — no runtime risk
          if (firstArgIsStatic && secondArgIsStatic) {
            return;
          }
          // Otherwise, at least one arg is dynamic — flag it
        } else {
          // Single-arg form: only safe when the first arg is a static absolute URL
          if (firstArgIsStatic) {
            return;
          }
        }

        if (!isInsideTryBlock(node)) {
          const argText = sourceCode.getText(firstArg);

          context.report({
            node,
            messageId: "requireTryCatch",
            data: { arg: argText },
            suggest: [
              {
                messageId: "wrapInTryCatch",
                fix(fixer) {
                  const stmt = findEnclosingStatement(node);
                  if (!stmt) return null;
                  const stmtText = sourceCode.getText(stmt);
                  const startLine = stmt.loc?.start.line;
                  const stmtLine = startLine !== undefined ? (sourceCode.lines[startLine - 1] ?? "") : "";
                  const indent = stmtLine.match(/^(\s*)/)?.[1] ?? "";
                  return fixer.replaceText(
                    stmt,
                    buildTryCatchSuggestion(stmtText, {
                      indent,
                      todoComment: "TODO: handle invalid URL for this code path.",
                      errorPrefix: "Invalid URL: ",
                    })
                  );
                },
              },
            ],
          });
        }
      },
    };
  },
});
