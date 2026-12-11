import { Code2, KeyRound, ShieldCheck, ExternalLink } from 'lucide-react';

export default function ApiDocsPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-14 sm:px-6 lg:px-8">
      <div className="glass-tile-strong flex flex-wrap items-center justify-between gap-4 rounded-[30px] p-7 sm:p-9">
        <div>
          <span className="rounded-full bg-sky-500/10 px-3 py-1 text-xs font-bold text-sky-700">
            For Developers & Agencies
          </span>
          <h1 className="mt-3 text-3xl font-extrabold text-slate-950 sm:text-4xl">
            BotDeck REST API
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Connect your CRM, course platform, or backend directly to BotDeck using scoped workspace API keys.
          </p>
        </div>
        <a
          href="/api/docs"
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-2 rounded-full bg-slate-950 px-5 py-3 text-xs font-bold text-white hover:bg-slate-800"
        >
          Open Interactive Swagger <ExternalLink className="h-4 w-4" />
        </a>
      </div>

      <div className="mt-8 grid gap-5 md:grid-cols-3">
        {[
          {
            icon: KeyRound,
            title: 'Simple Header Auth',
            desc: 'Generate bdk_live_... keys inside Dashboard → Settings → Developer API and pass via x-api-key.',
          },
          {
            icon: ShieldCheck,
            title: 'Workspace Scoped',
            desc: 'Every key stays isolated to your workspace and can be revoked instantly with one click.',
          },
          {
            icon: Code2,
            title: 'Base Endpoint',
            desc: 'https://botdeck.emperorsmartsolutions.com/api/v1',
          },
        ].map((item) => (
          <div key={item.title} className="glass-tile-strong rounded-3xl p-5">
            <item.icon className="h-5 w-5 text-sky-600" />
            <h2 className="mt-3 text-sm font-extrabold text-slate-950">{item.title}</h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 break-all">{item.desc}</p>
          </div>
        ))}
      </div>

      <div className="mt-8 space-y-6">
        <div className="glass-tile-strong rounded-3xl p-6">
          <h3 className="text-base font-extrabold text-slate-950">1. List Connected Bots</h3>
          <pre className="mt-3 overflow-x-auto rounded-2xl bg-slate-950 p-4 text-xs text-sky-300">
{`curl -X GET "https://botdeck.emperorsmartsolutions.com/api/v1/bots" \\
  -H "x-api-key: bdk_live_YOUR_API_KEY"`}
          </pre>
        </div>

        <div className="glass-tile-strong rounded-3xl p-6">
          <h3 className="text-base font-extrabold text-slate-950">2. Trigger a Targeted Broadcast</h3>
          <pre className="mt-3 overflow-x-auto rounded-2xl bg-slate-950 p-4 text-xs text-emerald-300">
{`curl -X POST "https://botdeck.emperorsmartsolutions.com/api/v1/campaigns" \\
  -H "x-api-key: bdk_live_YOUR_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "botId": "<YOUR_BOT_ID>",
    "name": "Weekly VIP Update",
    "messageText": "Your weekly briefing is live!",
    "audienceType": "VIP_ACTIVE"
  }'`}
          </pre>
        </div>
      </div>
    </div>
  );
}
