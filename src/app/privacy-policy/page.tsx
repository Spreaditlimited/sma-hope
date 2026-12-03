import { buildMetadata } from "@/lib/metadata";
import { PageHeader } from "@/components/page-header";
import { ContentPageBg } from "@/components/content-page-bg";

export const metadata = buildMetadata({
  title: "Privacy Policy",
  description:
    "How SMA Hope Foundation Nigeria collects, uses, shares, and protects personal data.",
  path: "/privacy-policy",
});

export default function PrivacyPolicyPage() {
  return (
    <ContentPageBg image="/home/home-what-is-sma.png">
      <PageHeader
        title="Privacy Policy"
        intro="How we collect, use, protect, and manage your personal information."
        backgroundImage="/home/home-what-is-sma.png"
      />

      <div className="container mx-auto px-4 py-12 md:py-20 max-w-5xl">
        <div className="space-y-16 md:space-y-20">
          {/* INTRO SECTION */}
          <section className="prose prose-lg md:prose-xl text-gray-700 max-w-3xl mx-auto md:text-left">
            <p className="text-sm font-semibold text-gray-500 uppercase tracking-wider mb-4">
              Last updated: November 25, 2026
            </p>
            <p className="font-medium text-gray-900">
              SMA Hope Foundation Nigeria (&quot;SMA Hope&quot;, &quot;we&quot;, &quot;us&quot;, or
              &quot;our&quot;) is committed to protecting your privacy.
            </p>
            <p>
              This Privacy Policy explains how we collect, use, disclose, and protect information
              when you use our website, make donations, purchase resources, submit forms, or
              otherwise interact with us.
            </p>
            <p className="italic text-gray-600">
              This policy is intended to align with applicable data protection obligations,
              including the Nigeria Data Protection Act (NDPA) 2023 and, where applicable, other
              international privacy requirements.
            </p>
          </section>

          <hr className="border-gray-200 max-w-3xl mx-auto" />

          <section className="prose prose-lg max-w-3xl mx-auto"><h2>Free learning accounts</h2><p>If you create a learning account, we store your name, email address, securely hashed password, enrolment, playback position, lesson completion and quiz answers. We use these records to provide the course, save your progress, protect your account and understand whether our teaching is useful. Account and course delivery relies on our agreement with you; security and programme evaluation support our legitimate interests.</p><p>You do not need to provide medical or genetic information. Course enrolment does not subscribe you to marketing. If you choose to submit course feedback, we store your rating and written comments with your learning account so you can update them. Authorised foundation administrators can read these responses to improve the course. Feedback is private and is not published as a testimonial. Please do not include personal medical information in your comments. Cloudflare Stream delivers the lesson videos and receives the technical information needed to stream them. Authorised foundation staff can view learning reports; reports prepared for funding partners use learner reference IDs without names or email addresses, and aggregate results.</p><p>We retain learning records to provide your course access and evaluate the programme. Contact help@smahope.org to request access, correction or deletion. We will confirm your identity before acting. Unrelated donation or financial records may have separate retention requirements.</p></section>
          <section className="max-w-4xl mx-auto prose prose-lg text-gray-700"><h2 className="text-2xl font-bold text-gray-900 mb-4">Clinician applications and practice evidence</h2><p>When you apply to our clinician network, we collect your contact details, country and region of practice, medical regulator, registration number, specialty, workplace, availability and consultation preference. We also hold the official verification links and practice evidence you provide, together with our verification decisions and review dates.</p><p>Uploaded licences and registration documents are kept in restricted Google Workspace storage, which may process them outside your country. Only you and authorised foundation administrators can access your uploaded evidence through the site. These documents are used to verify professional credentials and agree an appropriate role; they are not published or sent to advertising platforms. We use your account email to send application updates and private consultation alerts. These service emails contain no patient details. We record access and verification activity for accountability.</p><p>International clinicians volunteer their services. Patient access is granted separately after verification of the appropriate professional scope. To request access, correction or deletion of your application or evidence, contact help@smahope.org. We verify your identity and explain any legal or recordkeeping obligation that affects deletion.</p></section>
          {/* WHO WE ARE & LEGAL BASES */}
          <section className="grid grid-cols-1 md:grid-cols-2 gap-12 max-w-4xl mx-auto items-start">
            <div className="prose prose-lg text-gray-700">
              <h2 className="text-2xl font-bold text-gray-900 mb-4 border-b pb-2">Who We Are</h2>
              <p>
                SMA Hope Foundation Nigeria is a nonprofit organization focused on raising awareness
                about Spinal Muscular Atrophy (SMA), supporting families, and mobilizing advocacy
                and charitable support.
              </p>
              <p>
                If you have any privacy questions, contact us at{" "}
                <a href="mailto:help@smahope.org" className="text-[var(--primary)] hover:underline">
                  help@smahope.org
                </a>
                .
              </p>
            </div>

            <div className="prose prose-lg text-gray-700 bg-gray-50 p-6 md:p-8 rounded-2xl border border-gray-100">
              <h2 className="text-2xl font-bold text-gray-900 mb-4 border-b pb-2">
                Legal Bases for Processing
              </h2>
              <p>
                Depending on the context, we process personal data on one or more of the following
                legal bases:
              </p>
              <ul className="list-disc pl-6 space-y-2 marker:text-gray-400">
                <li>Your consent.</li>
                <li>Performance of a contract or transaction with you.</li>
                <li>Compliance with legal obligations.</li>
                <li>
                  Our legitimate interests, such as service security, fraud prevention, and program
                  improvement.
                </li>
              </ul>
            </div>
          </section>

          {/* ROW 2: COLLECTION & USAGE */}
          <section className="grid grid-cols-1 md:grid-cols-2 gap-12 max-w-4xl mx-auto items-start">
            <div className="prose prose-lg text-gray-700">
              <h2 className="text-2xl font-bold text-gray-900 mb-4 border-b pb-2">
                Information We Collect
              </h2>
              <h3 className="text-lg font-bold text-gray-900 mt-6 mb-2">
                Information you provide directly:
              </h3>
              <ul className="list-disc pl-6 space-y-2 marker:text-gray-400">
                <li>Contact details such as name, email address, phone number, and country.</li>
                <li>Messages, inquiries, and support requests submitted through forms or email.</li>
                <li>
                  Donation-related details (for example, donation amount and transaction reference).
                </li>
                <li>
                  Book or resource purchase details, where available through our checkout flow.
                </li>
                <li>For paid Nigerian clinician consultations, bank name, account number and the account name returned by Paystack. We use these to validate the payout destination and process approved consultation payments. Full bank numbers are encrypted in our database; account views show the last four digits. Bank setup and changes require a one-time code sent to the clinician’s existing account email. Paystack receives the bank information needed to validate the account and make the transfer. Financial records are accessible only to authorised people managing the payment.</li>
                <li>Any other information you choose to submit in forms or correspondence.</li>
                <li>If you choose Google sign-in, Google shares your name, verified email address and basic profile with SMA Hope to create or access your account. We do not request Gmail, Google Drive or other Google account content. Google sign-in does not subscribe you to course reminders or fundraising emails. A short-lived, protected first-party cookie can finish a new learning registration; advertising measurement still requires your separate optional cookie permission.</li>
              </ul>

              <h3 className="text-lg font-bold text-gray-900 mt-6 mb-2">
                Information collected automatically:
              </h3>
              <ul className="list-disc pl-6 space-y-2 marker:text-gray-400">
                <li>
                  Device and browser metadata, IP address, language, and approximate location.
                </li>
                <li>Pages viewed, interaction events, referral URLs, and session information.</li>
                <li>
                  Cookie identifiers and similar technologies, subject to your preferences where
                  required.
                </li>
              </ul>
            </div>

            <div className="prose prose-lg text-gray-700">
              <h2 className="text-2xl font-bold text-gray-900 mb-4 border-b pb-2">
                How We Use Information
              </h2>
              <ul className="list-disc pl-6 space-y-2 marker:text-gray-400">
                <li>Respond to inquiries, requests, and support needs.</li>
                <li>Process donations and other transactions.</li>
                <li>Provide receipts, confirmations, and service communications.</li>
                <li>Operate, maintain, and improve the website and our programs.</li>
                <li>Detect fraud, abuse, security incidents, and misuse.</li>
                <li>Comply with legal, accounting, tax, and regulatory obligations.</li>
                <li>
                  Send campaign updates and newsletters where you have opted in or where otherwise
                  permitted.
                </li>
              </ul>
            </div>
          </section>

          <section className="prose prose-lg max-w-3xl mx-auto"><h2>Spam and account protection</h2><p>We use Google reCAPTCHA v3 when you submit registration, sign-in, password reset, contact and newsletter forms. It evaluates technical and interaction signals to help distinguish legitimate requests from automated abuse. Google receives information needed to provide this security service; we do not send your form answers or course progress as reCAPTCHA action data. See <a href="https://policies.google.com/privacy">Google’s Privacy Policy</a> and <a href="https://policies.google.com/terms">Terms of Service</a>.</p></section>

          {/* ROW 3: SHARING & INTERNATIONAL TRANSFERS */}
          <section className="grid grid-cols-1 md:grid-cols-2 gap-12 max-w-4xl mx-auto items-start">
            <div className="prose prose-lg text-gray-700 bg-gray-50 p-6 md:p-8 rounded-2xl border border-gray-100">
              <h2 className="text-2xl font-bold text-gray-900 mb-4 border-b pb-2">
                How We Share Information
              </h2>
              <p className="font-medium text-gray-900">We do not sell personal data.</p>
              <p>We may share information with:</p>
              <ul className="list-disc pl-6 space-y-2 marker:text-gray-400">
                <li>
                  Payment processors and financial service providers (including Stripe and
                  Paystack).
                </li>
                <li>
                  Technology service providers that host, secure, or support our website and
                  communications.
                </li>
                <li>Professional advisers, auditors, or regulators where required.</li>
                <li>Law enforcement or authorities where disclosure is legally required.</li>
              </ul>
              <p className="italic text-sm mt-4">
                Third-party providers process data under their own privacy notices and terms. We
                encourage you to review those notices before submitting payment or sensitive
                information.
              </p>
            </div>

            <div className="prose prose-lg text-gray-700">
              <h2 className="text-2xl font-bold text-gray-900 mb-4 border-b pb-2">
                International Transfers
              </h2>
              <p>
                Some service providers may process data outside Nigeria. Where international
                transfers occur, we take reasonable steps to ensure safeguards are in place
                consistent with applicable data protection rules.
              </p>
            </div>
          </section>

          {/* HIGHLIGHT: YOUR PRIVACY RIGHTS */}
          <section className="max-w-4xl mx-auto bg-[#edf5fb] p-8 md:p-10 rounded-2xl border border-[#d4e4ef] shadow-sm">
            <h2 className="text-2xl font-bold text-gray-900 mb-4 border-b border-[#c3d8e8] pb-2">
              Your Privacy Rights
            </h2>
            <p className="text-gray-800 mb-4">
              Subject to applicable law, you may have the right to:
            </p>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-2 list-disc pl-6 marker:text-[var(--primary)] font-medium text-gray-800 mb-6">
              <li>Request access to the personal data we hold about you.</li>
              <li>Request correction or update of inaccurate or incomplete data.</li>
              <li>Request deletion of personal data in certain circumstances.</li>
              <li>Object to or request restriction of certain processing.</li>
              <li>Withdraw consent where processing is based on consent.</li>
              <li>Request portability of data where applicable.</li>
              <li>Complain to a relevant data protection regulator.</li>
            </ul>
            <p className="text-gray-800 font-medium bg-white p-4 rounded-lg inline-block border border-[#c3d8e8]">
              To exercise your rights, email{" "}
              <a href="mailto:help@smahope.org" className="text-[var(--primary)] hover:underline">
                help@smahope.org
              </a>
              . We may request verification before fulfilling a request.
            </p>
          </section>

          {/* ROW 4: RETENTION & SECURITY */}
          <section className="grid grid-cols-1 md:grid-cols-2 gap-12 max-w-4xl mx-auto items-start">
            <div className="prose prose-lg text-gray-700">
              <h2 className="text-2xl font-bold text-gray-900 mb-4 border-b pb-2">
                Data Retention
              </h2>
              <p>
                We retain personal data for as long as necessary to fulfill the purposes described
                in this policy, including legal, accounting, tax, reporting, and safeguarding
                obligations. Retention periods vary by record type and legal requirements.
              </p>
            </div>
            <div className="prose prose-lg text-gray-700">
              <h2 className="text-2xl font-bold text-gray-900 mb-4 border-b pb-2">Data Security</h2>
              <p>
                We apply technical and organizational safeguards designed to protect personal
                information from unauthorized access, misuse, loss, disclosure, or alteration. No
                online system is completely secure, so we cannot guarantee absolute security.
              </p>
            </div>
          </section>

          {/* ROW 5: COOKIES & CHILDREN */}
          <section className="grid grid-cols-1 md:grid-cols-2 gap-12 max-w-4xl mx-auto items-start">
            <div className="prose prose-lg text-gray-700 bg-gray-50 p-6 md:p-8 rounded-2xl border border-gray-100">
              <h2 id="cookies" className="text-2xl font-bold text-gray-900 mb-4 border-b pb-2">
                Cookies
              </h2>
              <p>
                We use cookies and similar technologies to keep the website functioning, remember
                preferences, and understand usage patterns.
              </p>
              <h3 className="text-lg font-bold text-gray-900 mt-4 mb-2">Cookie categories:</h3>
              <ul className="list-disc pl-6 space-y-2 marker:text-gray-400">
                <li>
                  <strong className="text-gray-900">Essential cookies:</strong> required for core
                  site and security functionality.
                </li>
                <li>
                  <strong className="text-gray-900">Analytics/performance cookies:</strong> help us
                  understand traffic and improve content. With your permission, Google Analytics measures visits to our public pages using cookie identifiers and technical information about your browser and device. We exclude account, admin, contact, checkout and email-preference pages, strip URL query strings and fragments, and send only the origin of referring websites. We do not send names, email addresses, form answers, learning progress, quiz results or medical records. Google Analytics advertising features and automatic form, search and video collection are disabled. Earlier Meta-only cookie permission does not activate Google Analytics. You can decline or withdraw permission through Cookie settings.
                </li>
                <li>
                  <strong className="text-gray-900">Optional advertising measurement (Meta Pixel and Conversions API):</strong> with
                  your permission, we use Meta Pixel to measure visits from our advertising and
                  support relevant ads on Facebook and Instagram. Meta may receive page URLs,
                  browser and device information, and cookie identifiers. We do not send contact
                  form contents, names, emails, passwords, course titles, learning activity, quiz answers or health records through this integration.
                  With advertising permission, a successful course account sign-up can also send a generic Lead event from our server using the registration page URL without query parameters, browser information, IP address where available and existing Meta cookie identifiers. An opaque event ID prevents duplicate delivery from being counted twice. Registration works if you decline.
                  The browser pixel remains excluded from account, admin, contact and book checkout pages. No lesson views, diagnoses or quiz results are shared with Meta.
                  Read <a href="https://www.facebook.com/privacy/policy/" target="_blank" rel="noopener noreferrer">Meta’s Privacy Policy</a> for how Meta uses this information.
                </li>
                <li>
                  <strong className="text-gray-900">Google Ads registration measurement:</strong> with separate optional permission, SMA Hope stores a valid Google ad-click identifier in its own attribution cookie for up to 30 days and sends a generic event only after a new learning account has been created successfully. Google’s tag may also set advertising cookies, normally lasting up to 90 days. The event contains an anonymous random registration reference to avoid duplicate counting, a clean registration page address and an ad-click identifier when available. Google also receives technical information needed to process the request, such as your IP address and browser information. We do not send names, emails, form answers, medical information, lesson activity or quiz results. We do not use enhanced conversions or personalised advertising signals. Tags stay off on private account, clinician and diagnostic pages; the learning registration form is the limited exception for this completion event. Earlier Meta or Analytics permission does not activate Google Ads measurement. If you decline or withdraw permission, measurement stops and the advertising-attribution cookies are removed. Registration remains available. See <a href="https://policies.google.com/privacy">Google’s Privacy Policy</a>.
                </li>
                <li>
                  <strong className="text-gray-900">Preference cookies:</strong> remember user
                  settings where available.
                </li>
              </ul>
              <p className="italic text-sm mt-4">
                You can accept or reject optional cookies using our cookie notice and change your choice at any time through Cookie settings in the footer. You
                may also manage cookies through browser settings. Disabling certain cookies may
                affect parts of site functionality.
              </p>
            </div>

            <div className="space-y-12">
              <div className="prose prose-lg text-gray-700">
                <h2 className="text-2xl font-bold text-gray-900 mb-4 border-b pb-2">
                  Children&apos;s Privacy
                </h2>
                <p>
                  Our website is intended for general audiences and not directed to children for
                  independent use. Where information related to children is shared in support or
                  medical contexts, this is expected to be provided by parents, guardians, or
                  authorized representatives.
                </p>
              </div>

              <div className="prose prose-lg text-gray-700">
                <h2 className="text-2xl font-bold text-gray-900 mb-4 border-b pb-2">
                  Third-Party Links
                </h2>
                <p>
                  Our website may link to third-party websites or services. We are not responsible
                  for their privacy practices, content, or security. Review third-party policies
                  before sharing personal information.
                </p>
              </div>
            </div>
          </section>

          <hr className="border-gray-200 max-w-3xl mx-auto" />

          {/* CHANGES & CONTACT */}
          <section className="grid grid-cols-1 md:grid-cols-2 gap-12 max-w-4xl mx-auto items-start">
            <div className="prose prose-lg text-gray-700">
              <h2 className="text-2xl font-bold text-gray-900 mb-4 border-b pb-2">
                Changes to This Policy
              </h2>
              <p>
                We may update this Privacy Policy from time to time to reflect legal, technical, or
                operational changes. Updates are effective when posted on this page, and the
                &quot;Last updated&quot; date will be revised.
              </p>
            </div>

            <div className="prose prose-lg text-gray-700 bg-gray-50 p-6 md:p-8 rounded-2xl border border-gray-100">
              <h2 className="text-2xl font-bold text-gray-900 mb-4 border-b pb-2">Contact Us</h2>
              <p className="mb-2">
                If you have questions, requests, or complaints regarding this policy, contact:
              </p>
              <address className="not-italic font-medium text-gray-900">
                SMA Hope Foundation Nigeria
                <br />
                Email:{" "}
                <a href="mailto:help@smahope.org" className="text-[var(--primary)] hover:underline">
                  help@smahope.org
                </a>
                <br />
                Website:{" "}
                <a href="https://smahope.org" className="text-[var(--primary)] hover:underline">
                  https://smahope.org
                </a>
              </address>
            </div>
          </section>
        </div>
      </div>
    </ContentPageBg>
  );
}
