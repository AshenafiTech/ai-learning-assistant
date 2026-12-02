import React from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ShieldCheck } from "lucide-react";

const Section = ({ title, children }) => (
  <section className="space-y-2">
    <h2 className="text-lg font-semibold text-slate-900">{title}</h2>
    <div className="text-slate-700 leading-relaxed space-y-2">{children}</div>
  </section>
);

const PrivacyPage = () => (
  <main className="min-h-screen bg-slate-50 px-4 py-12">
    <article className="max-w-2xl mx-auto bg-white border border-slate-200 rounded-2xl p-8 md:p-10 space-y-8">
      <Link to="/" className="inline-flex items-center gap-2 text-sm font-medium text-indigo-700 hover:text-indigo-800">
        <ArrowLeft className="w-4 h-4" aria-hidden="true" /> Back to Q Study
      </Link>

      <header className="space-y-2">
        <h1 className="flex items-center gap-3 text-3xl font-semibold text-slate-900">
          <ShieldCheck className="w-7 h-7 text-indigo-600" aria-hidden="true" />
          Privacy
        </h1>
        <p className="text-slate-600">How Q Study handles your account, your files and your study data.</p>
      </header>

      <Section title="What we store">
        <p>
          Your username, email address and a securely hashed password; the documents you upload and the text extracted
          from them; and the flashcards, quizzes, summaries, chat messages and progress you create.
        </p>
      </Section>

      <Section title="Where it is stored">
        <p>
          Account and study data are stored in a MongoDB Atlas database. Uploaded files are stored in Vercel Blob storage
          at long, unguessable addresses that are not listed anywhere; anyone who has a file's exact address can open it,
          so don't share those links if a document is private.
        </p>
      </Section>

      <Section title="How AI features work">
        <p>
          To create flashcards, quizzes, summaries and chat answers, the relevant text from your document is sent to
          Google's Gemini API. Q Study currently uses Gemini's free tier, under which Google may use submitted content to
          improve its products. Please don't upload documents containing sensitive personal information.
        </p>
        <p>To keep the service available for everyone, each account has daily AI limits.</p>
      </Section>

      <Section title="Deleting your data">
        <p>
          You can delete any document at any time; this also deletes its file and everything generated from it. You can
          delete your whole account from your Profile page, which permanently removes your account, all of your study
          data and all of your uploaded files.
        </p>
      </Section>

      <Section title="Cookies and tracking">
        <p>
          Q Study keeps your sign-in token in your browser's local storage. We don't use advertising or third-party
          tracking cookies.
        </p>
      </Section>
    </article>
  </main>
);

export default PrivacyPage;
