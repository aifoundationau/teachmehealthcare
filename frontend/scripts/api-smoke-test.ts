/**
 * Exercises the API routes in-process against a throwaway in-memory database, using
 * Firebase-style ID tokens signed with a local test key. Gemini, ImgBB and Stripe are left
 * unconfigured, so nothing leaves this machine; those calls must report "not configured".
 *
 *   npm run test:api
 */

import assert from "node:assert/strict";

import type { NextRequest as NextRequestType } from "next/server";

type RouteModule = Record<
  string,
  (req: NextRequestType, ctx: { params: Record<string, string> }) => Promise<Response>
>;

async function main() {
  process.env.PGLITE_DIR = "memory://";
  process.env.FIREBASE_PROJECT_ID = "test-project";
  for (const key of ["DATABASE_URL", "GEMINI_API_KEY", "IMGBB_API_KEY", "STRIPE_SECRET_KEY", "VERCEL"]) {
    delete process.env[key];
  }

  const { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair } = await import("jose");
  const { NextRequest } = await import("next/server");
  const { default: sharp } = await import("sharp");
  const { eq } = await import("drizzle-orm");
  const auth = await import("../src/server/auth");
  const { getDb } = await import("../src/server/db");
  const { medicalImages, users } = await import("../src/server/db/schema");
  const { claimRateLimit } = await import("../src/server/rateLimit");
  const { stripImageMetadata } = await import("../src/server/imgbb");

  const { privateKey, publicKey } = await generateKeyPair("RS256");
  const jwk = { ...(await exportJWK(publicKey)), kid: "test-key", alg: "RS256" };
  auth.setFirebaseKeySetForTesting(createLocalJWKSet({ keys: [jwk] }));

  const signToken = (uid: string, email: string, overrides: { audience?: string; email_verified?: boolean } = {}) =>
    new SignJWT({ email, email_verified: overrides.email_verified ?? true, auth_time: Math.floor(Date.now() / 1000), name: uid })
      .setProtectedHeader({ alg: "RS256", kid: "test-key" })
      .setIssuer("https://securetoken.google.com/test-project")
      .setAudience(overrides.audience ?? "test-project")
      .setSubject(uid)
      .setIssuedAt()
      .setExpirationTime("1h")
      .sign(privateKey);

  const asRoute = (mod: unknown) => mod as RouteModule;
  const routes = {
    health: asRoute(await import("../src/app/api/health/route")),
    register: asRoute(await import("../src/app/api/auth/supporter-register/route")),
    me: asRoute(await import("../src/app/api/auth/me/route")),
    config: asRoute(await import("../src/app/api/supporter/config/route")),
    checkout: asRoute(await import("../src/app/api/supporter/create-checkout-session/route")),
    images: asRoute(await import("../src/app/api/images/route")),
    image: asRoute(await import("../src/app/api/images/[imageId]/route")),
    imageAnnotations: asRoute(await import("../src/app/api/images/[imageId]/annotations/route")),
    annotation: asRoute(await import("../src/app/api/annotations/[annotationId]/route")),
    comments: asRoute(await import("../src/app/api/images/[imageId]/comments/route")),
    ask: asRoute(await import("../src/app/api/ai/ask/route")),
    search: asRoute(await import("../src/app/api/search/route")),
    adminRoles: asRoute(await import("../src/app/api/admin/roles/route")),
    superadmins: asRoute(await import("../src/app/api/admin/superadmins/route")),
    currency: asRoute(await import("../src/app/api/currency/route")),
    pricing: asRoute(await import("../src/app/api/pricing/route")),
    adminPricing: asRoute(await import("../src/app/api/admin/pricing/route")),
    adminItems: asRoute(await import("../src/app/api/admin/pricing/items/route")),
    adminItem: asRoute(await import("../src/app/api/admin/pricing/items/[itemId]/route")),
    messages: asRoute(await import("../src/app/api/messages/superadmin/route")),
    adminMessages: asRoute(await import("../src/app/api/admin/messages/route")),
    adminMessage: asRoute(await import("../src/app/api/admin/messages/[messageId]/route")),
    classroomAgent: asRoute(await import("../src/app/api/ai/classroom-agent/route")),
    scanIntake: asRoute(await import("../src/app/api/ai/scan-intake/route")),
  };
  const money = await import("../src/lib/money");
  const fx = await import("../src/server/fx");
  const { env } = await import("../src/server/env");
  const pathology = await import("../src/lib/pathologyChallenge");

  async function call(
    mod: RouteModule,
    method: string,
    path: string,
    opts: {
      token?: string;
      body?: unknown;
      form?: FormData;
      params?: Record<string, string>;
      headers?: Record<string, string>;
    } = {},
  ) {
    const headers = new Headers(opts.headers);
    if (opts.token) headers.set("authorization", `Bearer ${opts.token}`);
    let body: BodyInit | undefined;
    if (opts.form) body = opts.form;
    else if (opts.body !== undefined) {
      headers.set("content-type", "application/json");
      body = JSON.stringify(opts.body);
    }
    const req = new NextRequest(new URL(path, "http://localhost:3000"), { method, headers, body });
    const res = await mod[method](req, { params: opts.params ?? {} });
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : null };
  }

  let passed = 0;
  async function check(name: string, fn: () => Promise<void>) {
    try {
      await fn();
      passed++;
      console.log(`  ok  ${name}`);
    } catch (err) {
      console.error(`  FAIL ${name}`);
      throw err;
    }
  }

  const alice = await signToken("uid-alice", "alice@example.com");
  const bob = await signToken("uid-bob", "bob@example.com");
  const db = await getDb();
  const PRIVATE_FIELDS = ["email", "phone_number", "address", "supporter_comments"];

  console.log("Auth");
  await check("health responds", async () => {
    assert.equal((await call(routes.health, "GET", "/api/health")).status, 200);
  });
  await check("no token -> 401", async () => {
    assert.equal((await call(routes.me, "GET", "/api/auth/me")).status, 401);
  });
  await check("garbage token -> 401", async () => {
    assert.equal((await call(routes.me, "GET", "/api/auth/me", { token: "not-a-jwt" })).status, 401);
  });
  await check("token for another Firebase project -> 401", async () => {
    const token = await signToken("uid-x", "x@example.com", { audience: "other-project" });
    assert.equal((await call(routes.me, "GET", "/api/auth/me", { token })).status, 401);
  });
  await check("unverified email -> 403", async () => {
    const token = await signToken("uid-y", "y@example.com", { email_verified: false });
    assert.equal((await call(routes.me, "GET", "/api/auth/me", { token })).status, 403);
  });
  await check("register takes identity from the token, not the body", async () => {
    const res = await call(routes.register, "POST", "/api/auth/supporter-register", {
      token: alice,
      body: {
        email: "victim@example.com",
        role: "admin",
        firebase_uid: "uid-victim",
        full_name: "Alice <b>Nguyen</b>",
        profession: "Nurse",
        phone_number: "+61 412 345 678",
        supporter_comments: "Hello",
      },
    });
    assert.equal(res.status, 200);
    assert.equal(res.body.email, "alice@example.com");
    assert.equal(res.body.firebase_uid, "uid-alice");
    assert.equal(res.body.role, "supporter");
    assert.equal(res.body.full_name, "Alice Nguyen");
    assert.equal(res.body.phone_number, "+61412345678");
    assert.equal(res.body.supporter_comments, "Hello");
    assert.equal(res.body.app_tag, "healthlms");
  });
  await check("invalid phone number -> 422", async () => {
    const res = await call(routes.me, "PUT", "/api/auth/me", { token: alice, body: { phone_number: "call me" } });
    assert.equal(res.status, 422);
  });
  await check("profile update keeps unspecified fields and clears empty ones", async () => {
    const res = await call(routes.me, "PUT", "/api/auth/me", { token: alice, body: { address: "", profession: "Midwife" } });
    assert.equal(res.status, 200);
    assert.equal(res.body.profession, "Midwife");
    assert.equal(res.body.address, null);
    assert.equal(res.body.phone_number, "+61412345678");
  });
  await check("same verified email on a new sign-in links to the existing account", async () => {
    const first = await call(routes.me, "GET", "/api/auth/me", { token: alice });
    const relinked = await call(routes.me, "GET", "/api/auth/me", {
      token: await signToken("uid-alice-2", "Alice@Example.com"),
    });
    assert.equal(relinked.body.id, first.body.id);
    assert.equal(relinked.body.firebase_uid, "uid-alice-2");
  });

  const aliceNow = await signToken("uid-alice-2", "alice@example.com");
  await call(routes.me, "GET", "/api/auth/me", { token: bob });
  await db.update(users).set({ role: "doctor" }).where(eq(users.email, "bob@example.com"));
  const [bobUser] = await db.select().from(users).where(eq(users.email, "bob@example.com"));

  console.log("Images");
  const png = await sharp({ create: { width: 8, height: 8, channels: 3, background: "#808080" } }).png().toBuffer();
  const uploadForm = () => {
    const form = new FormData();
    form.append("file", new Blob([new Uint8Array(png)], { type: "image/png" }), "scan.png");
    form.append("title", "Right wrist X-ray");
    form.append("modality", "XRAY");
    form.append("body_region", "Wrist");
    form.append("is_anonymized", "true");
    return form;
  };
  await check("guest upload reports ImgBB not configured -> 503", async () => {
    const res = await call(routes.images, "POST", "/api/images", { form: uploadForm() });
    assert.equal(res.status, 503);
    assert.match(res.body.detail, /IMGBB_API_KEY/);
  });
  await check("doctor upload reports ImgBB not configured", async () => {
    const res = await call(routes.images, "POST", "/api/images", { token: bob, form: uploadForm() });
    assert.equal(res.status, 503);
    assert.match(res.body.detail, /IMGBB_API_KEY/);
  });
  await check("non-image upload -> 400", async () => {
    const form = uploadForm();
    form.set("file", new Blob(["hello"], { type: "image/png" }), "fake.png");
    assert.equal((await call(routes.images, "POST", "/api/images", { token: bob, form })).status, 400);
  });
  await check("EXIF metadata is removed before upload", async () => {
    const jpeg = await sharp({ create: { width: 8, height: 8, channels: 3, background: "#808080" } })
      .jpeg()
      .withExifMerge({ IFD0: { Copyright: "Patient: Jane Citizen" } })
      .toBuffer();
    assert.ok((await sharp(jpeg).metadata()).exif, "test image should start with EXIF data");
    const cleaned = await stripImageMetadata(jpeg, "scan.jpg");
    assert.equal(cleaned.mimeType, "image/jpeg");
    assert.equal((await sharp(cleaned.data).metadata()).exif, undefined);
  });

  const [image] = await db
    .insert(medicalImages)
    .values({
      title: "Right wrist X-ray",
      filePath: "https://i.ibb.co/test/scan.png",
      thumbnailPath: "https://i.ibb.co/test/scan-thumb.png",
      modality: "xray",
      bodyRegion: "Wrist",
      uploadedBy: bobUser.id,
      isAnonymized: true,
    })
    .returning();
  const imageParams = { imageId: String(image.id) };

  await check("list images with filters", async () => {
    const all = await call(routes.images, "GET", "/api/images?modality=xray&body_region=wri", { token: aliceNow });
    assert.equal(all.status, 200);
    assert.equal(all.body.length, 1);
    assert.equal(all.body[0].uploader_name, "uid-bob");
    const none = await call(routes.images, "GET", "/api/images?modality=mri", { token: aliceNow });
    assert.equal(none.body.length, 0);
  });

  console.log("Annotations");
  const finding = {
    finding_type: "fracture",
    finding_description: "Undisplaced distal radius fracture",
    severity: "moderate",
    location_on_image: '{"x": 42.5, "y": 68.1}',
  };
  let annotationId = 0;
  await check("supporters can't annotate", async () => {
    const res = await call(routes.imageAnnotations, "POST", "/x", { token: aliceNow, body: finding, params: imageParams });
    assert.equal(res.status, 403);
  });
  await check("invalid finding type -> 422", async () => {
    const res = await call(routes.imageAnnotations, "POST", "/x", {
      token: bob,
      body: { ...finding, finding_type: "broken" },
      params: imageParams,
    });
    assert.equal(res.status, 422);
  });
  await check("out-of-range coordinates -> 422", async () => {
    const res = await call(routes.imageAnnotations, "POST", "/x", {
      token: bob,
      body: { ...finding, location_on_image: '{"x": 140, "y": 10}' },
      params: imageParams,
    });
    assert.equal(res.status, 422);
  });
  await check("doctor annotates (search indexing skipped without Gemini)", async () => {
    const res = await call(routes.imageAnnotations, "POST", "/x", { token: bob, body: finding, params: imageParams });
    assert.equal(res.status, 201);
    assert.equal(res.body.author.full_name, "uid-bob");
    annotationId = res.body.id;
  });
  await check("annotation authors don't expose contact details", async () => {
    const res = await call(routes.imageAnnotations, "GET", "/x", { token: aliceNow, params: imageParams });
    assert.equal(res.body.length, 1);
    for (const field of PRIVATE_FIELDS) assert.equal(field in res.body[0].author, false, field);
  });
  await check("only the author edits an annotation", async () => {
    const params = { annotationId: String(annotationId) };
    const denied = await call(routes.annotation, "PUT", "/x", { token: aliceNow, body: { severity: "mild" }, params });
    assert.equal(denied.status, 403);
    const ok = await call(routes.annotation, "PUT", "/x", { token: bob, body: { severity: "mild", clinical_notes: null }, params });
    assert.equal(ok.status, 200);
    assert.equal(ok.body.severity, "mild");
    assert.equal(ok.body.finding_type, "fracture");
  });

  console.log("Comments");
  let rootId = 0;
  await check("anyone signed in can comment", async () => {
    const res = await call(routes.comments, "POST", "/x", { token: aliceNow, body: { content: "Is this a Colles fracture?" }, params: imageParams });
    assert.equal(res.status, 201);
    rootId = res.body.id;
  });
  await check("blank comment -> 422", async () => {
    const res = await call(routes.comments, "POST", "/x", { token: aliceNow, body: { content: "   " }, params: imageParams });
    assert.equal(res.status, 422);
  });
  await check("reply to a comment that doesn't exist -> 400", async () => {
    const res = await call(routes.comments, "POST", "/x", {
      token: bob,
      body: { content: "Reply", parent_id: 9999 },
      params: imageParams,
    });
    assert.equal(res.status, 400);
  });
  await check("replies are nested under their parent", async () => {
    await call(routes.comments, "POST", "/x", { token: bob, body: { content: "Yes, dorsal angulation.", parent_id: rootId }, params: imageParams });
    const res = await call(routes.comments, "GET", "/x", { token: aliceNow, params: imageParams });
    assert.equal(res.body.length, 1);
    assert.equal(res.body[0].replies.length, 1);
    assert.equal(res.body[0].replies[0].content, "Yes, dorsal angulation.");
  });
  await check("image detail has counts and a public uploader", async () => {
    const res = await call(routes.image, "GET", "/x", { token: aliceNow, params: imageParams });
    assert.equal(res.body.annotation_count, 1);
    assert.equal(res.body.comment_count, 2);
    for (const field of PRIVATE_FIELDS) assert.equal(field in res.body.uploader, false, field);
  });

  console.log("Unconfigured services");
  await check("AI question reports Gemini not configured", async () => {
    const res = await call(routes.ask, "POST", "/api/ai/ask", { token: aliceNow, body: { question: "What does a Colles fracture look like?" } });
    assert.equal(res.status, 503);
  });
  await check("search reports Gemini not configured", async () => {
    const res = await call(routes.search, "GET", "/api/search?q=fracture", { token: aliceNow });
    assert.equal(res.status, 503);
  });
  await check("checkout reports Stripe not configured", async () => {
    const res = await call(routes.checkout, "POST", "/x", { body: { amount_aud: 25 } });
    assert.equal(res.status, 503);
  });
  await check("supporter config is public", async () => {
    const res = await call(routes.config, "GET", "/x");
    assert.equal(res.status, 200);
    assert.equal(res.body.app_tag, "healthlms");
  });

  console.log("Rate limit and deletes");
  await check("one scholar search per minute per caller", async () => {
    assert.equal((await claimRateLimit(db, "test:caller", 60)).allowed, true);
    const second = await claimRateLimit(db, "test:caller", 60);
    assert.equal(second.allowed, false);
    assert.ok(second.retryAfterSeconds > 0 && second.retryAfterSeconds <= 60);
    assert.equal((await claimRateLimit(db, "test:other-caller", 60)).allowed, true);
  });
  await check("only the uploader deletes an image, and it cascades", async () => {
    assert.equal((await call(routes.image, "DELETE", "/x", { token: aliceNow, params: imageParams })).status, 403);
    assert.equal((await call(routes.image, "DELETE", "/x", { token: bob, params: imageParams })).status, 204);
    assert.equal((await call(routes.image, "GET", "/x", { token: bob, params: imageParams })).status, 404);
    const params = { annotationId: String(annotationId) };
    assert.equal((await call(routes.annotation, "DELETE", "/x", { token: bob, params })).status, 404);
  });

  console.log("Admin");
  const carol = await signToken("uid-carol", "carol@example.com");
  const dave = await signToken("uid-dave", "dave@example.com");
  await call(routes.me, "GET", "/api/auth/me", { token: carol });
  await call(routes.me, "GET", "/api/auth/me", { token: dave });
  await db.update(users).set({ role: "admin" }).where(eq(users.email, "carol@example.com"));
  await db.update(users).set({ role: "superadmin" }).where(eq(users.email, "dave@example.com"));
  const roleOf = async (email: string) => (await db.select().from(users).where(eq(users.email, email)))[0]?.role;

  await check("role assignments need a token and an admin", async () => {
    assert.equal((await call(routes.adminRoles, "GET", "/x")).status, 401);
    assert.equal((await call(routes.adminRoles, "GET", "/x", { token: aliceNow })).status, 403);
    assert.equal((await call(routes.superadmins, "GET", "/x")).status, 401);
    assert.equal((await call(routes.superadmins, "GET", "/x", { token: aliceNow })).status, 403);
    const res = await call(routes.adminRoles, "GET", "/x", { token: carol });
    assert.equal(res.status, 200);
    assert.ok(res.body.roleAssignments.supporter.includes("alice@example.com"));
  });
  await check("nobody can make themselves a SuperAdmin", async () => {
    const promote = { email: "alice@example.com", fullName: "Alice" };
    assert.equal((await call(routes.superadmins, "POST", "/x", { body: promote })).status, 401);
    assert.equal((await call(routes.superadmins, "POST", "/x", { token: aliceNow, body: promote })).status, 403);
    assert.equal((await call(routes.superadmins, "POST", "/x", { token: carol, body: promote })).status, 403);
    const selfAssign = { roleId: "superadmin", permissions: [], assignedEmails: ["alice@example.com"] };
    assert.equal((await call(routes.adminRoles, "POST", "/x", { body: selfAssign })).status, 401);
    assert.equal((await call(routes.adminRoles, "POST", "/x", { token: aliceNow, body: selfAssign })).status, 403);
    assert.equal(await roleOf("alice@example.com"), "supporter");
  });
  await check("admins assign ordinary roles but not administrator ones", async () => {
    const teacher = await call(routes.adminRoles, "POST", "/x", {
      token: carol,
      body: { roleId: "Teacher", permissions: [], assignedEmails: ["alice@example.com", "dave@example.com"] },
    });
    assert.equal(teacher.status, 200);
    assert.equal(teacher.body.assignedCount, 1);
    assert.equal(await roleOf("alice@example.com"), "teacher");
    assert.equal(await roleOf("dave@example.com"), "superadmin");
    const admin = await call(routes.adminRoles, "POST", "/x", {
      token: carol,
      body: { roleId: "admin", permissions: [], assignedEmails: ["alice@example.com"] },
    });
    assert.equal(admin.status, 403);
    const unknown = await call(routes.adminRoles, "POST", "/x", {
      token: carol,
      body: { roleId: "owner", permissions: [], assignedEmails: ["alice@example.com"] },
    });
    assert.equal(unknown.status, 422);
  });
  await check("a SuperAdmin can designate another SuperAdmin", async () => {
    const res = await call(routes.superadmins, "POST", "/x", { token: dave, body: { email: "carol@example.com", fullName: "Carol" } });
    assert.equal(res.status, 201);
    assert.equal(await roleOf("carol@example.com"), "superadmin");
  });

  console.log("Money rules");
  await check("amounts are rounded up to whole numbers, ignoring float noise", async () => {
    assert.equal(money.roundUpWhole(12.1), 13);
    assert.equal(money.roundUpWhole(12), 12);
    assert.equal(0.1 * 3 * 100, 30.000000000000004);
    assert.equal(money.roundUpWhole(0.1 * 3 * 100), 30);
    assert.equal(money.roundUpWhole(0.0001), 1);
    assert.equal(money.tokensToAud(3, 2), 6);
    assert.equal(money.tokensToAud(2.5, 1), 3);
    assert.equal(money.formatAud(1250.2), "AUD$1,251");
    assert.equal(money.formatTokens(1), "1 token");
    assert.equal(money.parseWholeAmount("12.01"), 13);
    assert.equal(money.parseWholeAmount("abc"), null);
    assert.equal(money.parseWholeAmount("-4"), null);
  });
  await check("USD conversions round up to at most 3 decimal places", async () => {
    assert.equal(money.audToUsd(25, 0.70246), 17.562); // 17.5615 rounds up
    assert.equal(money.audToUsd(1, 0.70246), 0.703);
    assert.equal(money.audToUsd(10, 0.7), 7);
    assert.equal(money.formatUsd(17.5615), "USD$17.562");
    assert.equal(money.formatUsd(7), "USD$7.00");
    assert.equal(money.formatUsd(1234.5), "USD$1,234.50");
  });
  await check("only visitors outside Australia and New Zealand get the USD conversion", async () => {
    assert.equal(money.regionForCountry("Australia"), "AU_NZ");
    assert.equal(money.regionForCountry("NZ"), "AU_NZ");
    assert.equal(money.regionForCountry("New Zealand / Aotearoa"), "AU_NZ");
    assert.equal(money.regionForCountry("US"), "INTERNATIONAL");
    assert.equal(money.regionForCountry("  "), null);
    // A saved geotag beats the IP country, which beats the timezone.
    assert.equal(money.resolvePricingRegion({ savedGeotagCountry: "Canada", ipCountry: "AU" }), "INTERNATIONAL");
    assert.equal(money.resolvePricingRegion({ savedGeotagCountry: null, ipCountry: "GB", browserTimezone: "Australia/Brisbane" }), "INTERNATIONAL");
    assert.equal(money.resolvePricingRegion({ browserTimezone: "Pacific/Auckland" }), "AU_NZ");
    assert.equal(money.resolvePricingRegion({ browserTimezone: "America/New_York" }), "INTERNATIONAL");
    assert.equal(money.resolvePricingRegion({}), "AU_NZ");
  });

  console.log("Currency and checkout");
  await check("currency endpoint gives the AUD/USD rate and the IP country", async () => {
    fx.setAudUsdRateForTesting({ usdPerAud: 0.70246, asOf: "2026-10-30", source: "test" });
    const res = await call(routes.currency, "GET", "/api/currency", { headers: { "x-vercel-ip-country": "US" } });
    assert.equal(res.status, 200);
    assert.equal(res.body.invoice_currency, "AUD");
    assert.equal(res.body.usd.usd_per_aud, 0.70246);
    assert.equal(res.body.detected_country, "US");
    fx.setAudUsdRateForTesting(null);
    const down = await call(routes.currency, "GET", "/api/currency");
    assert.equal(down.body.usd, null);
    assert.equal(down.body.detected_country, null);
  });
  await check("checkout charges whole AUD only, with Stripe's currency conversion switched off", async () => {
    const realFetch = globalThis.fetch;
    let sent: URLSearchParams | null = null;
    env.stripeSecretKey = "sk_test_smoke";
    globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
      sent = new URLSearchParams(String(init?.body));
      return new Response(JSON.stringify({ id: "cs_test", url: "https://checkout.stripe.com/test" }), { status: 200 });
    }) as typeof fetch;
    try {
      const ok = await call(routes.checkout, "POST", "/x", { token: aliceNow, body: { amount_aud: 12.1 } });
      assert.equal(ok.status, 200);
      assert.ok(sent);
      const params = sent as URLSearchParams;
      assert.equal(params.get("line_items[0][price_data][currency]"), "aud");
      assert.equal(params.get("line_items[0][price_data][unit_amount]"), "1300"); // AUD$12.10 rounded up to AUD$13
      assert.equal(params.get("adaptive_pricing[enabled]"), "false");
      assert.match(params.get("custom_text[submit][message]") ?? "", /Australian Dollars/);
      assert.equal(params.get("metadata[invoice_currency]"), "AUD");
      for (const body of [{ amount_aud: 25, currency: "usd" }, { amount_aud: 4 }, { amount_aud: 10_001 }, { amount_cents: 2500 }]) {
        assert.equal((await call(routes.checkout, "POST", "/x", { body })).status, 422, JSON.stringify(body));
      }
    } finally {
      globalThis.fetch = realFetch;
      env.stripeSecretKey = "";
    }
  });

  console.log("Pricing");
  const erin = await signToken("uid-erin", "erin@example.com");
  await call(routes.me, "GET", "/api/auth/me", { token: erin });
  await db.update(users).set({ role: "admin" }).where(eq(users.email, "erin@example.com"));
  await check("public pricing defaults to AUD$1 per token and an empty list", async () => {
    const res = await call(routes.pricing, "GET", "/api/pricing");
    assert.equal(res.status, 200);
    assert.equal(res.body.invoice_currency, "AUD");
    assert.equal(res.body.aud_per_token, 1);
    assert.deepEqual(res.body.items, []);
  });
  await check("only a SuperAdmin (not an admin) can change prices", async () => {
    const body = { aud_per_token: 2 };
    assert.equal((await call(routes.adminPricing, "PUT", "/x", { body })).status, 401);
    assert.equal((await call(routes.adminPricing, "PUT", "/x", { token: aliceNow, body })).status, 403);
    assert.equal((await call(routes.adminPricing, "PUT", "/x", { token: erin, body })).status, 403);
    assert.equal((await call(routes.adminPricing, "GET", "/x", { token: erin })).status, 403);
    const item = { name: "Case review", kind: "service", token_price: 5 };
    assert.equal((await call(routes.adminItems, "POST", "/x", { token: erin, body: item })).status, 403);
  });
  await check("token price is whole dollars, rounded up", async () => {
    const res = await call(routes.adminPricing, "PUT", "/x", { token: dave, body: { aud_per_token: 2.2 } });
    assert.equal(res.status, 200);
    assert.equal(res.body.aud_per_token, 3);
    assert.equal((await call(routes.adminPricing, "PUT", "/x", { token: dave, body: { aud_per_token: 0 } })).status, 422);
    assert.equal((await call(routes.adminPricing, "PUT", "/x", { token: dave, body: { aud_per_token: "5" } })).status, 422);
  });
  let itemId = 0;
  await check("SuperAdmin prices items in whole tokens; AUD price follows the token price", async () => {
    const res = await call(routes.adminItems, "POST", "/x", {
      token: dave,
      body: { name: "Radiology <b>case</b> review", kind: "service", token_price: 4.1, description: "One case" },
    });
    assert.equal(res.status, 201);
    assert.equal(res.body.name, "Radiology case review");
    assert.equal(res.body.token_price, 5);
    assert.equal(res.body.aud_price, 15);
    itemId = res.body.id;
    const bad = await call(routes.adminItems, "POST", "/x", { token: dave, body: { name: "X", kind: "subscription", token_price: 1 } });
    assert.equal(bad.status, 422);
    await call(routes.adminPricing, "PUT", "/x", { token: dave, body: { aud_per_token: 1 } });
    const list = await call(routes.pricing, "GET", "/api/pricing");
    assert.equal(list.body.items[0].aud_price, 5);
  });
  await check("hidden items are left off the public list but kept for the SuperAdmin", async () => {
    const params = { itemId: String(itemId) };
    const hidden = await call(routes.adminItem, "PUT", "/x", { token: dave, body: { is_active: false, token_price: 7 }, params });
    assert.equal(hidden.status, 200);
    assert.equal(hidden.body.is_active, false);
    assert.equal(hidden.body.token_price, 7);
    assert.equal(hidden.body.description, "One case");
    assert.equal((await call(routes.pricing, "GET", "/api/pricing")).body.items.length, 0);
    assert.equal((await call(routes.adminPricing, "GET", "/x", { token: dave })).body.items.length, 1);
    assert.equal((await call(routes.adminItem, "PUT", "/x", { token: erin, body: { is_active: true }, params })).status, 403);
    assert.equal((await call(routes.adminItem, "DELETE", "/x", { token: erin, params })).status, 403);
    assert.equal((await call(routes.adminItem, "DELETE", "/x", { token: dave, params })).status, 204);
    assert.equal((await call(routes.adminItem, "DELETE", "/x", { token: dave, params })).status, 404);
  });

  console.log("Written messages to the SuperAdmin");
  let messageId = 0;
  await check("signed-in users send refund requests in writing", async () => {
    const request = { category: "refund_request", subject: "Refund request", body: "I paid AUD$25 on 1 November by mistake." };
    assert.equal((await call(routes.messages, "POST", "/x", { body: request })).status, 401);
    assert.equal((await call(routes.messages, "POST", "/x", { token: aliceNow, body: { ...request, body: "short" } })).status, 422);
    const res = await call(routes.messages, "POST", "/x", { token: aliceNow, body: request });
    assert.equal(res.status, 201);
    assert.equal(res.body.status, "open");
    assert.equal(res.body.sender_email, "alice@example.com");
    messageId = res.body.id;
    const again = await call(routes.messages, "POST", "/x", { token: aliceNow, body: request });
    assert.equal(again.status, 429);
  });
  await check("senders see only their own messages", async () => {
    assert.equal((await call(routes.messages, "GET", "/x", { token: aliceNow })).body.length, 1);
    assert.equal((await call(routes.messages, "GET", "/x", { token: bob })).body.length, 0);
  });
  await check("only a SuperAdmin reads and resolves them", async () => {
    assert.equal((await call(routes.adminMessages, "GET", "/x", { token: aliceNow })).status, 403);
    assert.equal((await call(routes.adminMessages, "GET", "/x", { token: erin })).status, 403);
    const inbox = await call(routes.adminMessages, "GET", "/api/admin/messages?status=open", { token: dave });
    assert.equal(inbox.status, 200);
    assert.equal(inbox.body.length, 1);
    const params = { messageId: String(messageId) };
    assert.equal((await call(routes.adminMessage, "PATCH", "/x", { token: erin, body: { status: "resolved" }, params })).status, 403);
    const resolved = await call(routes.adminMessage, "PATCH", "/x", { token: dave, body: { status: "resolved" }, params });
    assert.equal(resolved.status, 200);
    assert.equal(resolved.body.status, "resolved");
    assert.ok(resolved.body.resolved_at);
    assert.equal((await call(routes.adminMessages, "GET", "/api/admin/messages?status=open", { token: dave })).body.length, 0);
  });

  console.log("Classroom Medical Intelligence Agent");
  await check("extracts medical definitions, local regional news, and worldwide academic articles", async () => {
    const res = await call(routes.classroomAgent, "POST", "/api/ai/classroom-agent", {
      body: {
        messages: [
          {
            senderName: "Dr. Sarah Jennings",
            role: "Physician",
            message: "Look at the alveolar consolidation and positive spine sign with a parapneumonic pleural effusion.",
          },
          {
            senderName: "Alex Lee",
            role: "Student",
            message: "Should we confirm with POCUS before diagnostic thoracentesis?",
          },
        ],
        geolocation: {
          suburb: "Parkwood",
          state: "QLD",
          postcode: "4214",
          country: "Australia",
          latitude: -27.95,
          longitude: 153.38,
        },
        aiModel: "gemini-3.5-flash-lite",
        skipExternalNetwork: true,
      },
    });
    assert.equal(res.status, 200);
    assert.equal(res.body.modelUsed, "gemini-3.5-flash-lite");
    const terms = res.body.extractedDefinitions.map((d: { term: string }) => d.term);
    assert.ok(terms.includes("Alveolar Consolidation"), "should extract Alveolar Consolidation");
    assert.ok(terms.includes("Parapneumonic Pleural Effusion"), "should extract Parapneumonic Pleural Effusion");
    assert.ok(terms.includes("Positive Spine Sign"), "should extract Positive Spine Sign");
    assert.ok(res.body.regionalNews.length >= 2, "should return localized regional news");
    assert.ok(
      res.body.regionalNews.every((n: { url?: string }) => typeof n.url === "string" && n.url.startsWith("https://")),
      "every regional news article must include an external https:// source link",
    );
    assert.ok(
      res.body.regionalNews.some((n: { region: string; title: string }) =>
        `${n.region} ${n.title}`.includes("Parkwood") || `${n.region} ${n.title}`.includes("QLD"),
      ),
      "regional news must reflect user geolocation",
    );
    assert.ok(res.body.academicArticles.length >= 1, "should return worldwide academic articles");
    assert.ok(
      !res.body.academicQuery.toLowerCase().includes("parkwood") &&
        !res.body.academicQuery.toLowerCase().includes("qld"),
      "worldwide academic query must NOT be geolocation-bound",
    );
    assert.ok(res.body.facultyReply?.message, "student message should generate contextual faculty reply");
  });
  await check("classroom agent rejects unknown properties (additionalProperties: false -> 422)", async () => {
    const res = await call(routes.classroomAgent, "POST", "/api/ai/classroom-agent", {
      body: {
        messages: [{ senderName: "Alex", role: "Student", message: "Checking pneumonia" }],
        geolocation: { suburb: "Parkwood", state: "QLD", country: "Australia" },
        unexpectedField: true,
      },
    });
    assert.equal(res.status, 422);
  });

  console.log("Pre-Upload AI Physician Scan Intake Agent");
  await check("inspects scan as physician and returns editable clinical draft", async () => {
    const form = new FormData();
    form.append("file", new Blob([new Uint8Array(png)], { type: "image/png" }), "chest-xray-pneumonia.png");
    form.append("skip_external_network", "true");
    const res = await call(routes.scanIntake, "POST", "/api/ai/scan-intake", { form });
    assert.equal(res.status, 200);
    assert.ok(res.body.physicianDescription && res.body.physicianDescription.length >= 20);
    assert.ok(res.body.suggestedModality);
    assert.ok(res.body.suggestedBodyRegion);
    assert.ok(res.body.suggestedTitle);
    assert.ok(Array.isArray(res.body.visualFindings) && res.body.visualFindings.length >= 1);
  });
  await check("scan intake rejects non-image uploads -> 400", async () => {
    const form = new FormData();
    form.append("file", new Blob(["not-an-image"], { type: "image/png" }), "bad.png");
    const res = await call(routes.scanIntake, "POST", "/api/ai/scan-intake", { form });
    assert.equal(res.status, 400);
  });

  console.log("Spot-the-Pathology Heatmap Challenges (IoU)");
  await check("awards full, partial, and zero marks based on IoU overlap", async () => {
    const targets = pathology.extractGroundTruthTargets({
      finding: "RML Consolidation",
      annotations: [{ id: "ann-1", type: "ellipse", x: 58, y: 68, width: 28, height: 22, label: "Lower Lobe Opacity" }],
    });
    const exactClick = pathology.normalizeStudentSelection({ x: 58, y: 68 }, { x: 58, y: 68 }, { width: 28, height: 22 });
    const full = pathology.evaluatePathologyChallenge(exactClick, targets);
    assert.equal(full.grade, "full");
    assert.equal(full.marksAwarded, 10);
    assert.equal(full.iou, 1);

    const partialBox = pathology.normalizeStudentSelection({ x: 40, y: 55 }, { x: 60, y: 75 });
    const partial = pathology.evaluatePathologyChallenge(partialBox, targets);
    assert.equal(partial.grade, "partial");
    assert.ok(partial.marksAwarded > 0 && partial.marksAwarded < 10);

    const missBox = pathology.normalizeStudentSelection({ x: 5, y: 5 }, { x: 18, y: 18 });
    const miss = pathology.evaluatePathologyChallenge(missBox, targets);
    assert.equal(miss.grade, "none");
    assert.equal(miss.marksAwarded, 0);
  });

  console.log(`\nAll ${passed} checks passed.`);
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
