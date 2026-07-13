import { RuleTester } from "eslint";
import { describe, it } from "vitest";
import { requireNewUrlTryCatchRule } from "./require-new-url-try-catch";

const cjsRuleTester = new RuleTester({
  languageOptions: {
    ecmaVersion: 2022,
    sourceType: "commonjs",
  },
});

const esmRuleTester = new RuleTester({
  languageOptions: {
    ecmaVersion: 2022,
    sourceType: "module",
  },
});

describe("require-new-url-try-catch", () => {
  it("valid: new URL with dynamic arg inside try block passes (CommonJS)", () => {
    cjsRuleTester.run("require-new-url-try-catch", requireNewUrlTryCatchRule, {
      valid: [
        `try { const u = new URL(env); } catch (e) {}`,
        `try { return new URL(rawUrl); } catch (e) {}`,
        `function f(url) { try { new URL(url); } catch (e) {} }`,
        // static string literal — never throws
        `const u = new URL("https://example.com/path");`,
        // template literal with no substitutions — static
        `const u = new URL(\`https://example.com/path\`);`,
        // relative URL with static base — both args known at compile time
        `const u = new URL("/path", "https://example.com");`,
        // relative URL with static template base
        `const u = new URL(\`/path\`, \`https://example.com\`);`,
      ],
      invalid: [],
    });
  });

  it("valid: new URL with dynamic arg inside try block passes (ES module)", () => {
    esmRuleTester.run("require-new-url-try-catch", requireNewUrlTryCatchRule, {
      valid: [`try { const u = new URL(dynamicUrl); } catch (e) {}`],
      invalid: [],
    });
  });

  it("invalid: bare new URL with variable arg reports error", () => {
    cjsRuleTester.run("require-new-url-try-catch", requireNewUrlTryCatchRule, {
      valid: [],
      invalid: [
        {
          code: `const u = new URL(rawUrl);`,
          errors: [
            {
              messageId: "requireTryCatch",
              data: { arg: "rawUrl" },
              suggestions: [
                {
                  messageId: "wrapInTryCatch",
                  output: `try {\n  const u = new URL(rawUrl);\n} catch (err) {\n  // TODO: handle invalid URL for this code path.\n  throw new Error(\n    "Invalid URL: " + (err instanceof Error ? err.message : String(err)),\n    { cause: err },\n  );\n}`,
                },
              ],
            },
          ],
        },
      ],
    });
  });

  it("invalid: bare new URL with env var arg reports error", () => {
    cjsRuleTester.run("require-new-url-try-catch", requireNewUrlTryCatchRule, {
      valid: [],
      invalid: [
        {
          code: `const u = new URL(process.env.SOME_URL);`,
          errors: [
            {
              messageId: "requireTryCatch",
              data: { arg: "process.env.SOME_URL" },
              suggestions: [
                {
                  messageId: "wrapInTryCatch",
                  output: `try {\n  const u = new URL(process.env.SOME_URL);\n} catch (err) {\n  // TODO: handle invalid URL for this code path.\n  throw new Error(\n    "Invalid URL: " + (err instanceof Error ? err.message : String(err)),\n    { cause: err },\n  );\n}`,
                },
              ],
            },
          ],
        },
      ],
    });
  });

  it("invalid: bare new URL with template literal substitution reports error", () => {
    cjsRuleTester.run("require-new-url-try-catch", requireNewUrlTryCatchRule, {
      valid: [],
      invalid: [
        {
          code: "const u = new URL(`${server}/search`);",
          errors: [
            {
              messageId: "requireTryCatch",
              suggestions: [
                {
                  messageId: "wrapInTryCatch",
                  output: "try {\n  const u = new URL(`${server}/search`);\n} catch (err) {\n  // TODO: handle invalid URL for this code path.\n  throw new Error(\n    \"Invalid URL: \" + (err instanceof Error ? err.message : String(err)),\n    { cause: err },\n  );\n}",
                },
              ],
            },
          ],
        },
      ],
    });
  });

  it("invalid: bare new URL with dynamic base arg reports error", () => {
    cjsRuleTester.run("require-new-url-try-catch", requireNewUrlTryCatchRule, {
      valid: [],
      invalid: [
        {
          code: `const u = new URL("/path", dynamicBase);`,
          errors: [
            {
              messageId: "requireTryCatch",
              suggestions: [
                {
                  messageId: "wrapInTryCatch",
                  output: `try {\n  const u = new URL("/path", dynamicBase);\n} catch (err) {\n  // TODO: handle invalid URL for this code path.\n  throw new Error(\n    "Invalid URL: " + (err instanceof Error ? err.message : String(err)),\n    { cause: err },\n  );\n}`,
                },
              ],
            },
          ],
        },
      ],
    });
  });
});
