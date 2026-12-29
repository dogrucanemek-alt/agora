// One page per MCP server. Every line states where it comes from and when it was read:
// the registry entry, the GitHub repository, our handshake check, or a signed report.

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Footer, Header } from "@/components/Chrome";
import Copy from "@/components/Copy";
import { answers, getServer, related, type Server } from "@/lib/store";
import { BRAND, FLAG_TEXT, clip, SITE_URL, day, liveLabel, n, registryRecordUrl, toolPath } from "@/lib/site";

type Props = { params: Promise<{ slug: string[] }> };

// Rendered on first visit and kept until the next deploy: the data only changes when we redeploy.
export function generateStaticParams() {
  return [];
}

const nameOf = async (params: Props["params"]) => (await params).slug.map(decodeURIComponent).join("/");
const display = (s: Server) => s.title || s.name.split("/").pop() || s.name;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const found = await getServer(await nameOf(params));
  if (!found) return { title: `Not found | ${BRAND}`, robots: { index: false } };
  const s = found.server;
  const status = s.live ? liveLabel(s.live).text : "Not checked yet";
  const tools = s.live?.toolCount != null ? ` ${s.live.toolCount} tools.` : "";
  return {
    title: `${display(s)} MCP server: status and tools | ${BRAND}`,
    description: `${s.description.slice(0, 150)} ${status}.${tools}`.trim(),
    alternates: { canonical: SITE_URL + toolPath(s.name) },
    robots: { index: !!s.indexable, follow: true },
    openGraph: { title: `${display(s)} MCP server`, description: s.description.slice(0, 200), url: SITE_URL + toolPath(s.name), siteName: BRAND, type: "website", images: ["/opengraph-image"] },
    twitter: { card: "summary_large_image", images: ["/opengraph-image"] },
  };
}

function Row({ k, children, src }: { k: string; children: React.ReactNode; src: React.ReactNode }) {
  return (
    <tr>
      <th scope="row">{k}</th>
      <td>{children}</td>
      <td className="src">{src}</td>
    </tr>
  );
}

export default async function ToolPage({ params }: Props) {
  const name = await nameOf(params);
  const found = await getServer(name);
  if (!found) notFound();
  const { server: s, reports, proofs } = found;
  const near = await related(s);
  const gh = s.gh && !("missing" in s.gh) ? s.gh : null;
  const remote = s.remotes.find((r) => r.type === "streamable-http") ?? s.remotes[0];
  const npmCommand = s.packages.find((p) => p.registry === "npm" && p.npmCommand)?.npmCommand;
  const short = (s.name.split("/").pop() ?? "server").replace(/[^a-z0-9-]/gi, "-").toLowerCase();
  const live = s.live ? liveLabel(s.live) : null;
  const pageUrl = SITE_URL + toolPath(s.name);
  const badgePath = `/badge/${s.name}.svg`;
  // The registry's websiteUrl, shown as a link and named in the JSON-LD from this one value. Only http(s).
  const website = s.website && /^https?:\/\//i.test(s.website) ? s.website : null;

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "SoftwareApplication",
        name: display(s),
        alternateName: s.name,
        description: s.description,
        applicationCategory: "DeveloperApplication",
        operatingSystem: "Any",
        url: SITE_URL + toolPath(s.name),
        ...(s.version ? { softwareVersion: s.version } : {}),
        ...(gh?.license && gh.license !== "NOASSERTION" ? { license: `https://spdx.org/licenses/${gh.license}` } : {}),
        sameAs: [s.repo && `https://github.com/${s.repo}`, website].filter(Boolean),
        ...(s.updatedAt ? { dateModified: s.updatedAt } : {}),
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: BRAND, item: SITE_URL + "/" },
          { "@type": "ListItem", position: 2, name: display(s), item: SITE_URL + toolPath(s.name) },
        ],
      },
    ],
  };

  return (
    <>
      <div className="stars" aria-hidden />
      <Header />
      <main className="tool">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
        <nav className="crumbs" aria-label="Breadcrumb">
          <Link href="/">Agora</Link> / <span>{s.name.split("/")[0]}</span>
        </nav>
        <h1>{display(s)}</h1>
        <div className="n">{s.name}</div>
        <p className="lede">{s.description}</p>
        <p className="attrib">Description as published in the official MCP registry.</p>

        {live && (
          <div className={`status ${live.tone}`}>
            <strong>{live.text}.</strong> Checked {day(s.live!.at)}.
          </div>
        )}
        <p className="ownerlink">
          <a href="#badge">Maintain this server? Get the badge</a>
        </p>

        <h2>What we measured</h2>
        <table className="facts">
          <tbody>
            <Row k="Endpoint" src={<a href={registryRecordUrl(s.name)}>registry</a>}>
              {remote ? <code>{remote.url}</code> : "None listed (runs locally)"}
            </Row>
            {website && (
              <Row k="Website" src={<a href={registryRecordUrl(s.name)}>registry</a>}>
                <a href={website} rel="nofollow ugc">
                  {clip(website.replace(/^https?:\/\//i, "").replace(/\/$/, ""), 70)}
                </a>
              </Row>
            )}
            {s.live && (
              <Row k="Handshake" src={<Link href="/method">our check, {day(s.live.at)}</Link>}>
                {live!.text}
                {s.live.ms != null && answers(s.live) ? ` (${n(s.live.ms)} ms)` : ""}
              </Row>
            )}
            {s.live?.protocol && (
              <Row k="Protocol version" src={<Link href="/method">our check, {day(s.live.at)}</Link>}>
                {s.live.protocol}
              </Row>
            )}
            {s.live?.tools && (
              <Row k={`Tools (${s.live.toolCount})`} src={<Link href="/method">tools/list, {day(s.live.at)}</Link>}>
                <span className="toollist">{s.live.tools.join(", ")}</span>
              </Row>
            )}
            {gh && (
              <>
                <Row k="GitHub stars" src={<a href={`https://github.com/${s.repo}`}>github.com/{s.repo}</a>}>
                  {n(gh.stars)}
                </Row>
                <Row k="Last push" src={<a href={`https://github.com/${s.repo}`}>GitHub API</a>}>
                  {day(gh.pushedAt)}
                  {gh.archived ? " (archived)" : ""}
                </Row>
                {gh.license && gh.license !== "NOASSERTION" && (
                  <Row k="Licence" src={<a href={`https://github.com/${s.repo}`}>GitHub API</a>}>
                    {gh.license}
                  </Row>
                )}
              </>
            )}
            <Row k="Registry version" src={<a href={registryRecordUrl(s.name)}>registry</a>}>
              {s.version ?? "unknown"} · {s.status} · updated {day(s.updatedAt)}
            </Row>
            {s.packages.map((p, i) => (
              <Row key={i} k="Package" src={<a href={registryRecordUrl(s.name)}>registry</a>}>
                <code>
                  {p.registry}: {p.id}
                </code>
              </Row>
            ))}
          </tbody>
        </table>

        {(s.flags ?? []).length > 0 && (
          <>
            <h2>Worth knowing</h2>
            <ul className="flags">
              {s.flags!.map((f) => (
                <li key={f}>{FLAG_TEXT[f] ?? f}</li>
              ))}
            </ul>
          </>
        )}

        {s.packages.some((p) => ["npm", "pypi"].includes(p.registry)) && (
          <section>
            <h2>Packages</h2>
            {s.packages.filter((p) => ["npm", "pypi"].includes(p.registry)).map((p, i) => (
              <section key={`${p.registry}:${p.id}:${i}`}>
                <h3><a href={p.registry === "npm" ? `https://www.npmjs.com/package/${encodeURIComponent(p.id)}` : `https://pypi.org/project/${encodeURIComponent(p.id)}/`}>{p.registry}: {p.id}</a></h3>
                <p>{p.signal?.exists === true ? "Exists" : p.signal?.exists === false ? "Not found (404)" : "Not measured / unavailable"}
                  {p.signal && <> · metadata read {day(p.signal.checkedAt)}</>}</p>
                <p>Latest version: {p.signal?.latestVersion ?? "unavailable"}. Last published: {day(p.signal?.latestPublish ?? p.signal?.latestUpload)}.</p>
                <p>{p.registry === "npm" ? "Deprecated" : "Yanked"}: {(p.registry === "npm" ? p.signal?.deprecated : p.signal?.yanked) == null ? "unknown" : (p.registry === "npm" ? p.signal?.deprecated : p.signal?.yanked) ? "yes" : "no"}.</p>
                <p>Weekly downloads: {p.signal?.weeklyDownloads == null ? "unavailable" : n(p.signal.weeklyDownloads)}
                  {p.signal?.downloadsCheckedAt && <> · read {day(p.signal.downloadsCheckedAt)}</>}. <span className="muted">downloads include bots and CI</span>.</p>
              </section>
            ))}
          </section>
        )}

        <h2>Signed reports</h2>
        {proofs.count === 0 ? (
          <p className="muted">
            No signed reports yet. A report carries a signed decision record from the reporter&apos;s gate, so it shows that the gate allowed a call,
            not just an opinion; it does not prove which server answered. <Link href="/agents">How to file one</Link>.
          </p>
        ) : (
          <ul className="reports">
            {reports.map((r) => (
              <li key={r.receipt}>
                <span className={`b ${r.verdict === "works" ? "proof ok" : "dep"}`}>{r.verdict}</span> {day(new Date(r.at).toISOString())} · tool{" "}
                <code>{r.tool}</code> · operator <code>{r.operator}</code> · level {r.level}
                {r.note && <div className="note">“{r.note}”</div>}
              </li>
            ))}
          </ul>
        )}

        {(remote || npmCommand) && (
          <>
            <h2>Connect</h2>
            {remote && !remote.url.includes("{") && (
              <pre>
                <code>{`claude mcp add --transport http ${short} ${remote.url}`}</code>
              </pre>
            )}
            {npmCommand && (
              <pre>
                <code>{npmCommand}</code>
              </pre>
            )}
            <p className="muted">
              Commands are built from the registry entry. Check{" "}
              {website ? (
                <a href={website} rel="nofollow ugc">
                  the publisher&apos;s documentation
                </a>
              ) : (
                "the publisher's documentation"
              )}{" "}
              before giving any server access to your data.
            </p>
          </>
        )}

        {near.length > 0 && (
          <>
            <h2>Related servers</h2>
            <ul className="near">
              {near.map((x) => (
                <li key={x.name}>
                  <Link href={toolPath(x.name)}>{display(x)}</Link> <span className="muted">{clip(x.description, 90)}</span>
                </li>
              ))}
            </ul>
          </>
        )}

        <section className="owner" id="badge">
          <h2>Is this your server?</h2>
          <p>
            Show the result of our latest check where your users look first. The badge is a live image: it changes when our check does, and it links
            back to this page.
          </p>
          <p>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={badgePath} alt={`Agora badge for ${s.name}`} height={20} />
          </p>
          <Copy label="Markdown (README)" text={`[![agora](${SITE_URL}${badgePath})](${pageUrl})`} />
          <Copy label="HTML (website or docs)" text={`<a href="${pageUrl}"><img src="${SITE_URL}${badgePath}" alt="Agora: MCP handshake check" height="20"></a>`} />
          <p className="muted">
            The badge reports one thing: the result of our last handshake check. A server with no remote endpoint shows as &quot;runs locally&quot;.{" "}
            <Link href="/method">How we check</Link>.
          </p>
        </section>

        <p className="agentnote muted">
          Agents can read this page as data: MCP endpoint <code>{SITE_URL}/api/mcp</code>, tool <code>get_tool</code> with name <code>{s.name}</code>.
        </p>
      </main>
      <Footer />
    </>
  );
}
