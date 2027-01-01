# Site memory

<!-- site-memory/1 -->

What this site's agents (the engineer, its repairs, the designer and the maker) decided and learned, so a mistake fixed once stays fixed.
Every build, repair and design run reads it first. It is your file: edit, add or delete any line, and add sections of your own.
One line per entry: `- date · what — why: reason (from where)`.
An owner decision that relays your words reads `- date · intent — owner's words: "…" — examples, not rules: … — why: …`: your words kept verbatim, the intent in one sentence, and what you named only as an example.

## Owner decisions
_(none yet)_

## Never do
_(none yet)_

## Product decisions
- 2026-12-23 · Remove AI Label 首屏只有一条主路：投放区（内含一个 Choose file 次按钮）和一个主按钮；样例、移除文件、去定价都做成带下划线的文字链接。 — why: 渲染检查发现样例按钮和第二实心按钮会分散首屏的唯一主操作，站长要求工具保持简洁。 (from run_d4aa3a80-d98-design)

## Open issues
- 2027-01-01 · B2 payments continuation: live Waffo catalog for store STO_0kCJqcL98UCUvxOk63wuFg verified EMPTY in live mode (onetimeProducts[], subscriptionProducts[], storeWebhooks[]) via introspection-validated GraphQL — safe to cre — why: Turns 7-10 verified the live store is genuinely empty (ambiguous earlier reads resolved) and reverse-engineered the create payloads from node_modules/@waffo/pancake-ts; the next run must not relearn this or risk duplicate products. The scratch route in worker. (from run_efa14f3c-19c)
- 2027-01-01 · Offline Waffo gate: .cache/offline-pay.mjs (real handlers, node:sqlite shim, fixture RSA keys, fetch monkey-patched to mock-waffo.invalid, fixture project prj_offline_fixture) runs to its FIRST case and fails at its own  — why: Task rule "Stop setup if unverified" makes this harness a hard gate; the failure is in the scratch harness, not backend/pay.mjs or backend/waffo.mjs, both re-read in full on 2027-01-02. (from run_0277b8e9-e49)
- 2026-12-30 · Offline Waffo verification (.cache/offline-pay.mjs on real handlers, isolated node:sqlite storage, fixture RSA keys, fetch monkey-patched to mock-waffo.invalid) still fails at the plan's verifyWaffo offline-waffo.mjs:56  — why: Task rule: "Stop setup if unverified" — offline-waffo.mjs on the real handlers is a hard gate before piping live PAYMENT_* secrets or touching the live catalog; the run also hit an ambiguous live catalog read (storeWebhooks [], empty lists) conflicting with wr (from run_c1ecf109-5d6)
- 2026-12-30 · Live Waffo catalog read (.cache/waffo-catalog.mjs, turn 6) returned store STO_0kCjQqc… with storeWebhooks [] and empty onetime/subscription lists — before writing any product or webhook, re-read the complete catalog with — why: wrangler.toml [vars] carries five PROD_* ids and the task mentions an existing webhook at remove-ai-label.kevinzrzgg.workers.dev, which the empty read cannot explain; task rule: stop on incomplete or ambiguous reads. (from run_a972084d-c7e)
- 2026-12-30 · Google sign-in is fully live on remove-ai-label and remove-ai-label-preview: both Workers hold GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET (no broker secrets exist), /api/auth/config says sign_in_ready=true, and /api/auth/ — why: 2026-12-30 repair verified it with curl on both Workers after piping both secrets; earlier entries about GOOGLE_CLIENT_ID missing are superseded. (from run_0b044c8e-33e)
- 2026-12-30 · Google sign-in is now fully paired on remove-ai-label and remove-ai-label-preview: GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are both on the Workers (check_site_setup missing=[]), production /api/auth/config returns sign — why: 2026-12-30 repair: the owner saved the Client ID in Studio after earlier runs could only put the secret; both were piped with wrangler secret put, no code changed. (from run_c3c8b344-543)
- 2026-12-29 · GOOGLE_CLIENT_SECRET (owner's new value, piped) confirmed on remove-ai-label AND remove-ai-label-preview via check_site_setup (missing=[]); production /api/auth/config returns sign_in_ready=false because GOOGLE_CLIENT_ID — why: orq_r14dtxzafj / orq_rpsq2jk1r0: the run environment holds only SHIPSITE_SECRET_GOOGLE_CLIENT_SECRET, never the Client ID, so no agent can put it; the routes honestly answer 409 google_auth_not_configured meanwhile. (from run_7584aa71-5e5)
- 2026-12-29 · GOOGLE_CLIENT_SECRET (owner's new value) is on both Workers; GOOGLE_CLIENT_ID was never saved in Studio (client_rejected), so googleReady=false and the Google auth routes honestly answer 409 google_auth_not_configured un — why: The pairing fix (orq_r14dtxzafj) completes only when the owner copies Client ID + Secret from the same OAuth client and saves both in Studio; the ID is not in the run environment or wrangler.toml, so no agent can put it. (from run_0ea7022b-d81)

## Lessons
- 2026-12-30 · Not-ready tool primary buttons must never carry aria-disabled="true": QA/Playwright press refuses them (Timeout before pressRefusal). Convey not-ready with a dim class + label naming what is missing; the press must answe — why: t9 probe: both tool primaries (photo/video) carried aria-disabled and blocked the video-no-file/photo-no-file samples; after dropping the attribute and answering the press with focus+error, both samples press OK. (from run_9aad9f7f-c12)
- 2026-12-30 · 深色地面上的控件自查要点：实心主按钮在浅卡上边缘对比不足 3:1，需加 2px 深色边沿；hover/pressed 用「加深」而非「变淡」；FAQ 等内容分隔不用 1px 细线，用间距或色阶。 — why: render 1 实测三条阻断项（controls:contrast 1.6–2.0:1、controls:answer ΔE≈0、design-tell:hairline）均为此类，修复已写入 variant_defaults。 (from run_52422e36-693-design)
- 2026-12-30 · Scratch files written under .cache/ (e.g. the offline-waffo verification harness .cache/offline-pay.mjs) do not persist across turns on the runner — write the harness and run it in the same turn, or keep it in a director — why: Run of 2026-12-31: turn 3 wrote a 12.7k-char harness (.cache/offline-pay.mjs) that passed turn-3 execution; turn 4 found .cache/ empty (list_files), so the offline verification had to be redone from scratch — two turns lost per attempt. (from run_65f9e2f3-297)
- 2026-12-30 · wrangler.toml WAFFO_PRODUCT_* lines are duplicated (also sitting wrongly under [version_metadata]); never sed-delete them across the whole file — remove/restore per env table after the live catalog read verifies each id, — why: turn-6 bulk sed removed WAFFO_STORE_ID and all WAFFO_PRODUCT_* from every env table; reverted at close of run to keep the live bindings. (from run_a972084d-c7e)
- 2026-12-28 · new_page how-do-i-remove-the-ai-info-label-from-instagram 已废弃：平台判定与已上线页 /remove-ai-label-from-instagram 重复（add_page_duplicate），该页已覆盖该问句，不要再提交此新页。 — why: 2026-12-28 自动任务核查：新页构建中断后重试被判定重复，需求已由现有 Instagram 专页覆盖。 (from dijiang:turn_b3ead8e16b5e4b1b8cfd)
