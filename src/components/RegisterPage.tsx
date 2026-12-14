import { useState, type FormEvent } from 'react';
import { ShieldCheck, Sparkles } from 'lucide-react';
import { api } from '../api';
import { COPY, type Lang } from '../i18n';
import type { PublicRegistrationResult } from '../types';

interface RegisterPageProps {
  lang: Lang;
  onChangeLang: (lang: Lang) => void;
  onSuccess: (result: PublicRegistrationResult) => void;
}

export function RegisterPage({ lang, onChangeLang, onSuccess }: RegisterPageProps) {
  const t = COPY[lang];

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('Khairabad, Sitapur');
  const [birthday, setBirthday] = useState('');
  const [gender, setGender] = useState('Female');
  const [registrationConsent, setRegistrationConsent] = useState(false);
  const [marketingConsent, setMarketingConsent] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanName = name.trim();
    if (cleanName.length < 2) {
      setError(
        lang === 'hi'
          ? 'कृपया ग्राहक का पूरा नाम दर्ज करें।'
          : 'Please enter the customer’s full name.',
      );
      return;
    }

    const digits = phone.replace(/\D/g, '');
    const normalized =
      digits.length === 12 && digits.startsWith('91')
        ? digits.slice(2)
        : digits.length === 11 && digits.startsWith('0')
          ? digits.slice(1)
          : digits;
    if (!/^[6-9]\d{9}$/.test(normalized)) {
      setError(
        lang === 'hi'
          ? 'कृपया सही 10 अंकों का भारतीय मोबाइल नंबर दर्ज करें (6-9 से शुरू)।'
          : 'Please enter a valid 10-digit Indian mobile number starting with 6–9.',
      );
      return;
    }

    if (!registrationConsent) {
      setError(
        lang === 'hi'
          ? 'कृपया कस्टमर क्लब रजिस्ट्रेशन सहमति बॉक्स पर टिक करें।'
          : 'Please check the required registration consent box to continue.',
      );
      return;
    }

    try {
      setLoading(true);
      const result = await api.registerCustomer({
        name: cleanName,
        phone: normalized,
        registrationConsent,
        marketingConsent,
        city: city.trim(),
        birthday,
        gender,
      });
      onSuccess(result);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-[calc(100vh-65px)] bg-zinc-50/70 px-4 py-8 sm:px-6 lg:py-12">
      <div className="mx-auto max-w-xl">
        {/* Language Toggle & Header */}
        <div className="mb-6 flex items-center justify-between gap-4">
          <div className="text-xs font-medium text-zinc-500">
            PARI COLLECTION · KHAIRABAD
          </div>
          <div
            role="group"
            aria-label="Language switcher"
            className="inline-flex items-center rounded-lg border border-zinc-200 bg-white p-0.5"
          >
            <button
              type="button"
              onClick={() => onChangeLang('en')}
              className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                lang === 'en' ? 'bg-[#D4007F] text-white' : 'text-zinc-600'
              }`}
            >
              English
            </button>
            <button
              type="button"
              onClick={() => onChangeLang('hi')}
              className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                lang === 'hi' ? 'bg-[#D4007F] text-white' : 'text-zinc-600'
              }`}
            >
              हिंदी
            </button>
          </div>
        </div>

        <section className="rounded-2xl border border-zinc-200 bg-white p-6 sm:p-8">
          <div className="border-b border-zinc-100 pb-5">
            <div className="inline-flex items-center gap-2 rounded bg-[#FFFF00] px-2.5 py-1 text-xs font-bold text-zinc-900">
              <Sparkles className="h-3.5 w-3.5 text-[#D4007F]" />
              <span>{t.regSubtitle}</span>
            </div>
            <h1 className="mt-3 font-display text-2xl font-bold text-zinc-900 sm:text-3xl">
              {t.regTitle}
            </h1>
          </div>

          <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-5">
            {error && (
              <div
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800"
              >
                {error}
              </div>
            )}

            <div>
              <label
                htmlFor="reg-name"
                className="block text-sm font-semibold text-zinc-800"
              >
                {t.fullNameLabel} <span className="text-[#D4007F]">*</span>
              </label>
              <input
                id="reg-name"
                type="text"
                required
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t.fullNamePlaceholder}
                className="mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-4 py-3 text-base text-zinc-900 placeholder:text-zinc-400 focus:border-[#FF0099] focus:outline-none focus:ring-2 focus:ring-[#FF0099]/20"
              />
            </div>

            <div>
              <label
                htmlFor="reg-phone"
                className="block text-sm font-semibold text-zinc-800"
              >
                {t.mobileLabel} <span className="text-[#D4007F]">*</span>
              </label>
              <div className="mt-1.5 flex items-center rounded-lg border border-zinc-300 bg-white focus-within:border-[#FF0099] focus-within:ring-2 focus-within:ring-[#FF0099]/20">
                <span className="border-r border-zinc-200 bg-zinc-50 px-3.5 py-3 font-mono text-sm font-medium text-zinc-600 rounded-l-lg">
                  +91
                </span>
                <input
                  id="reg-phone"
                  type="tel"
                  inputMode="numeric"
                  required
                  autoComplete="tel-national"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder={t.mobilePlaceholder}
                  className="w-full rounded-r-lg px-4 py-3 font-mono text-base text-zinc-900 placeholder:font-sans placeholder:text-zinc-400 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="reg-city"
                  className="block text-sm font-medium text-zinc-700"
                >
                  {t.cityLabel}
                </label>
                <input
                  id="reg-city"
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder={t.cityPlaceholder}
                  className="mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-900 focus:border-[#FF0099] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="reg-birthday"
                  className="block text-sm font-medium text-zinc-700"
                >
                  {t.birthdayLabel}
                </label>
                <input
                  id="reg-birthday"
                  type="date"
                  value={birthday}
                  onChange={(e) => setBirthday(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-900 focus:border-[#FF0099] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="reg-gender"
                className="block text-sm font-medium text-zinc-700"
              >
                {t.genderLabel}
              </label>
              <select
                id="reg-gender"
                value={gender}
                onChange={(e) => setGender(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-900 focus:border-[#FF0099] focus:outline-none"
              >
                <option value="Female">Female</option>
                <option value="Other">Other</option>
                <option value="Prefer not to say">Prefer not to say</option>
              </select>
            </div>

            {/* Required Registration Consent */}
            <div className="space-y-3 border-t border-zinc-100 pt-4">
              <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-zinc-200 bg-zinc-50/80 p-3.5">
                <input
                  type="checkbox"
                  checked={registrationConsent}
                  onChange={(e) => setRegistrationConsent(e.target.checked)}
                  className="mt-0.5 h-5 w-5 shrink-0 accent-[#D4007F]"
                />
                <span className="text-xs leading-relaxed text-zinc-800">
                  <strong className="font-semibold text-zinc-900">Required: </strong>
                  {t.regConsentLabel}
                </span>
              </label>

              {/* Optional WhatsApp Marketing Consent */}
              <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-zinc-200 bg-white p-3.5">
                <input
                  type="checkbox"
                  checked={marketingConsent}
                  onChange={(e) => setMarketingConsent(e.target.checked)}
                  className="mt-0.5 h-5 w-5 shrink-0 accent-[#D4007F]"
                />
                <span className="text-xs leading-relaxed text-zinc-700">
                  {t.mktConsentLabel}
                </span>
              </label>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-[#D4007F] px-6 py-4 text-base font-semibold text-white transition-colors hover:bg-[#B8006E] disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF0099]"
            >
              {loading ? t.submitting : t.submitRegister}
            </button>

            <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-4 text-xs leading-relaxed text-zinc-600">
              <div className="flex items-center gap-2 font-semibold text-zinc-800">
                <ShieldCheck className="h-4 w-4 text-[#D4007F]" />
                <span>{t.privacyTitle}</span>
              </div>
              <p className="mt-1.5">{t.privacyBody}</p>
            </div>
          </form>
        </section>
      </div>
    </main>
  );
}
