# DrugPricing accounts, saved workspaces, and MCP

Concept report · December 3, 2026

DrugPricing supports drug market research using public NADAC acquisition-cost benchmarks and FDA product and package data. Its audience analyzes prices, products, manufacturers, and changes over time. NADAC describes pharmacy acquisition costs and does not show what patients pay at the pharmacy.

The proposed additions are **account-required access to a hosted, read-only MCP** and **account-required cloud workspace saving**. The MCP should be usable from a development machine and from Claude on an iPhone away from home. An account can support both features without creating an account-linked search history. Browser sign-in, hosted lookup, and cloud saving can ship independently.

## Agent access to DrugPricing

MCP gives an agent a standard way to discover a tool, learn its arguments, call it, and read a structured result. With a direct REST integration, custom client code would supply the tool definition and call the REST endpoint. Either path exposes an HTTP interface to the caller. A hosted MCP gives the Claude app a supported entry point without requiring a custom chat app.

| Design | Best use | Trade-off |
| --- | --- | --- |
| MCP in the existing ASP.NET app | Recurring drug and price lookups from supported chat clients | One production service and shared pricing logic. The MCP route needs its own authorization policy. |
| Separate MCP executable in the same repository | Local experimentation or independent hosting and releases | A sibling `mcp/` project can call the REST API. Hosted operation adds a separate service to run. |
| Direct Postgres MCP | Private, ad hoc reporting or ETL diagnostics | Agents need schema context, correct joins, a read-only role, query timeouts, and result limits. |
| Direct REST API or CLI | An integration whose client code you control | A compact response can deliver the same token savings. The integration supplies tool discovery and invocation. |

The proposed production layout puts the tool handlers in `server/Mcp/` and exposes `/mcp` over HTTPS. The handlers call pricing services in-process. The web frontend continues to use the REST search endpoints, and Postgres stays private. Keep query logic in the existing service and repository layers. For NADAC and FDA work, preserve stored NDC normalization, FDA package joins and delisting rules, search row limits, effective dates, and pricing units. [Project guidance](../../../AGENTS.md) · [Production setup](../../production.md)

Claude supports custom remote connectors on web, desktop, and mobile. Set up the connector on the web and use it from the iPhone. Anthropic's cloud makes the MCP calls, so it needs to reach the authenticated endpoint over HTTPS on port 443. A VPN on the phone alone does not give Anthropic that access. OpenAI documents direct custom MCP connections on ChatGPT web, including read/fetch access for Pro and fuller support for eligible workspaces. Treat Claude iOS as the mobile acceptance target and verify any additional clients when implementing. [Claude remote connector docs](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp) · [ChatGPT custom MCP docs](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt)

### Example price lookup

A user asks Claude for the latest NADAC for atorvastatin 20 mg tablets. Claude sends an access token to DrugPricing and calls a tool. ASP.NET checks that the token was issued for this MCP resource and grants `prices:read`. The tool asks the pricing service for a bounded set of matching packages. The identity provider participates in sign-in and authorization. Claude sends the lookup directly to DrugPricing.

```http
POST /mcp HTTP/1.1
Host: api.example.com
Authorization: Bearer <access-token>
Content-Type: application/json

{
  "jsonrpc": "2.0",
  "id": 7,
  "method": "tools/call",
  "params": {
    "name": "lookup_nadac_prices",
    "arguments": { "description": "atorvastatin 20 mg tablets" }
  }
}
```

The following C# shows the proposed endpoint and tool wiring. Auth configuration, input validation, and the lookup service implementation are outside this sketch.

```csharp
builder.Services.AddMcpServer()
  .WithHttpTransport()
  .WithTools<NadacTools>();

app.MapMcp("/mcp").RequireAuthorization("PricesRead");
```

```csharp
[McpServerToolType]
public sealed class NadacTools
{
  [McpServerTool(Name = "lookup_nadac_prices", ReadOnly = true)]
  [Description("Look up recent NADAC prices by drug name, strength, and form.")]
  public static Task<NadacLookupResult> LookupPrices(
    string description,
    NadacPriceLookup lookup,
    CancellationToken cancellationToken)
  {
    return lookup.LatestByPackageAsync(description, cancellationToken);
  }
}
```

A response excerpt with fictional data shows what Claude would use to write its answer. The SDK handles protocol details and can expose the tool argument schema to the client. [C# MCP SDK](https://csharp.sdk.modelcontextprotocol.io/concepts/getting-started.html)

```json
{
  "jsonrpc": "2.0",
  "id": 7,
  "result": {
    "structuredContent": {
      "source": "NADAC",
      "matchCount": 1,
      "matches": [
        {
          "packageNdc": "11111-2222-01",
          "pricePerUnit": 0.0432,
          "pricingUnit": "EA",
          "effectiveDate": "2026-11-25"
        }
      ]
    }
  }
}
```

The existing browser NADAC search takes a description or NDC and a required date range. It returns matching price rows. An agent tool can choose an appropriate window, return bounded results, and ask for a package selection when several match. A separate history tool could return the first and latest prices, effective dates, percent change, and pricing unit for a selected package. Large summaries belong closer to Postgres when fetching raw history would routinely hit the row limit. [Current NADAC request](../../../server/Endpoints/NadacSearchRequest.cs) · [Current NADAC endpoints](../../../server/Endpoints/NadacPriceEndpoints.cs)

### Token use

Compact results drive the savings. Summarizing a year of history in code keeps raw price rows out of the model's context. A stable tool also saves discovery work when an agent would otherwise read route code, inspect the database schema, or retry SQL. Tool descriptions and arguments consume context, and a wrapper that returns the entire REST payload may cost more than a direct call. A REST endpoint or CLI returning the same summary can achieve similar savings. [OpenAI MCP guide](https://developers.openai.com/api/docs/guides/tools-connectors-mcp)

## Accounts and authorization

Use one DrugPricing account across the website and the MCP. OpenID Connect handles website sign-in, after which ASP.NET can use a secure browser session cookie. OAuth lets the user authorize Claude to call the MCP with a scoped access token. Keep a stable internal user ID and map it to the identity provider's issuer and subject. EF Core can store app preferences, workspace ownership, and permissions. [OpenID Connect overview](https://openid.net/developers/how-connect-works/) · [MCP authorization](https://apps.extensions.modelcontextprotocol.io/api/documents/authorization.html)

- **Managed identity.** Auth0 is a candidate for hosted sign-in, MFA or passkeys, recovery, and MCP authorization. Start on the free tier and verify both flows before committing to a provider or paying for a feature. Check MCP discovery, client registration, resource and scope handling, and token validation with Claude.
- **Self-hosted identity.** ASP.NET Core Identity with the EF Core store handles accounts and browser sessions. A separate Identity context can use the same Postgres database with its own migrations. Identity's built-in bearer token is proprietary. A separate OAuth layer such as OpenIddict would support the MCP authorization flow and add operational responsibility.
- **Other home apps.** Reuse the provider where supported, with a separate client registration and permissions per app. Keep a local recovery login for critical home services where supported. A single sign-in provider can make outages or lockouts affect multiple services.

Auth0's free tier currently lists five Organizations, ten Applications, and ten APIs per tenant. Organizations group users by customer or team. A personal setup may use none. The DrugPricing website and home dashboards each generally use an Application registration. Claude can have its own client registration, and `/mcp` can be an API resource. Counts and plan terms should be rechecked before broader adoption. [Auth0 pricing](https://auth0.com/pricing) · [Free-tier entity limits](https://support.auth0.com/center/s/article/creating-multiple-auth0-free-plan-tenants-for-separate-projects) · [Auth0 C# MCP example](https://auth0.com/blog/secure-csharp-mcp-server-with-auth0/) · [Microsoft Identity guide](https://learn.microsoft.com/en-us/aspnet/core/security/authentication/identity-api-authorization?view=aspnetcore-10.0) · [OpenIddict guide](https://documentation.openiddict.com/guides/getting-started/creating-your-own-server-instance)

For email-and-password accounts, Auth0 can issue sign-up verification and password reset links, host the reset flow, and send an optional welcome email. With social sign-in, the upstream provider handles account recovery. Auth0's built-in sender is suitable for testing. For production email delivery, configure a transactional email provider in Auth0. [Auth0 email templates](https://tus.auth0.com/docs/customize/email/email-templates) · [Auth0 email delivery guidance](https://support.auth0.com/center/s/article/Emails-to-Gmail-from-Auth0-never-arrive)

## Workspace privacy and production protections

A saved workspace is private market research. It can reveal which drugs, manufacturers, or price movements someone is tracking. A search term can also invite a mistaken assumption about what that person takes. The public source data and a user's private research activity have different access requirements.

Browser workspaces currently store tabs, criteria, and pins in local storage. Standalone search uses session storage. Keep that local workflow available, and make **Save to account** an explicit action. Cloud saving can store the layout, search criteria, and pin data needed to restore the workspace. Use product and package identifiers where they are sufficient and preserve any pinned snapshot information required by the existing behavior. A saved workspace may contain search criteria, while ordinary searches should continue without account-linked history. [Client persistence guidance](../../../client/AGENTS.md#persistence)

| Protection | Proposed behavior |
| --- | --- |
| Workspace ownership | Derive ownership from the authenticated account. Scope every read, update, and delete to that owner. Test with two accounts. |
| MCP permissions | Grant read-only pricing access. Keep cloud workspaces outside the initial tool surface. |
| Search privacy | Keep drug names, request bodies, workspace payloads, MCP arguments, and access tokens out of logs, traces, error reports, and analytics. Record operational counts and latency without query content. |
| Storage and backups | Encrypt the volume holding accounts and workspaces, and encrypt backups separately. Keep backup keys separate and verify restoration. Keep Postgres private, use HTTPS for public traffic, and use TLS for database connections that cross hosts. |
| Deletion | Let users delete workspaces and accounts. Document backup retention and how restores handle previously deleted data. |
| External processing | Make clear that Claude receives the lookup as part of the chat when a user invokes the connector. DrugPricing can avoid keeping its own search history independently of Claude's conversation handling. |

Volume encryption protects offline copies of storage. The running app can still read the data, so access controls and ownership checks protect against cross-account exposure. Consider application-level encryption only if there is a specific need to keep workspace contents unreadable in a database dump without a key held outside Postgres. [PostgreSQL encryption options](https://www.postgresql.org/docs/encryption-options.html)

Terms can describe the market-research purpose and audience. A privacy notice can explain local versus account storage, what the app sends or receives through the connector, who can access saved data, and how deletion works. Before opening cloud saves to the public, review the actual data flows and obligations for the intended audience. This report records the design discussion about terms and privacy notices. [FTC privacy and breach guidance](https://www.ftc.gov/business-guidance/resources/health-breach-notification-rule-basics-business)

## Possible delivery order

1. Validate website sign-in and the MCP authorization flow with the chosen provider. A connector restricted to the maintainer's account is enough to verify access from the development machine and Claude on iPhone.
2. Add the hosted, read-only MCP with bounded package lookup and price summaries. Check that the connector grants pricing access only and that request bodies and tokens stay out of logs.
3. Add explicit cloud workspace saves after deciding what to persist, how to restore pins, and how to handle ownership, deletion, and encrypted backups.
4. Consider broader registration, account settings, and adoption across home apps once there is a concrete use for them.
