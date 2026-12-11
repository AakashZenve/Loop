/**
 * Default policy documents rendered by PolicyModal and PolicyDocumentPage
 * alongside live metadata from /api/privacy/policies/current.
 */
export const POLICY_DOCUMENTS = {
  PRIVACY_POLICY: {
    key: 'PRIVACY_POLICY',
    tab: 'privacy-policy',
    title: 'Privacy Policy',
    subtitle: 'How Loopiaz collects, uses, stores, and protects your personal and portfolio data.',
    defaultVersion: '1.0.0',
    defaultUpdated: 'December 2026',
    sections: [
      {
        id: 'information-collected',
        heading: '1. Information We Collect',
        paragraphs: [
          'We collect information you provide directly when creating a Loopiaz account, building your crew portfolio, posting or applying to casting briefs, or contacting support.',
        ],
        bullets: [
          'Account details such as your name, email address, phone number, city, and craft/department.',
          'Portfolio materials including bios, credits, showreel links, profile photos, and uploaded attachments.',
          'Support communications and technical diagnostics needed to keep your account secure.',
        ],
      },
      {
        id: 'how-we-use',
        heading: '2. How We Use Information',
        paragraphs: [
          'Your data is used to operate your public portfolio page, route casting and crew briefs, verify sign-ins, process optional plan subscriptions, and respond to support requests.',
        ],
      },
      {
        id: 'contact',
        heading: '3. Contact & Requests',
        paragraphs: [
          'For privacy questions or support requests, email supportloopiaz@zenvevet.com or visit the Privacy Settings dashboard.',
        ],
      },
    ],
  },
  DATA_SECURITY_POLICY: {
    key: 'DATA_SECURITY_POLICY',
    tab: 'data-security-policy',
    title: 'Data Security Policy',
    subtitle: 'Technical and organizational safeguards protecting Loopiaz accounts and files.',
    defaultVersion: '1.0.0',
    defaultUpdated: 'December 2026',
    sections: [
      {
        id: 'encryption-auth',
        heading: '1. Authentication & Transport Security',
        paragraphs: [
          'Loopiaz protects sessions using HttpOnly cookies, CSRF token validation on mutating requests, salted password hashing, and rate limiting across authentication and API endpoints.',
        ],
      },
      {
        id: 'file-uploads',
        heading: '2. Upload & Attachment Controls',
        paragraphs: [
          'Uploaded media and support attachments are validated for file type and size before storage, with private attachments restricted to authorized owners and administrators.',
        ],
      },
    ],
  },
  USER_RIGHTS_POLICY: {
    key: 'USER_RIGHTS_POLICY',
    tab: 'user-rights-policy',
    title: 'User Rights & Consent Policy',
    subtitle: 'Your rights to access, export, update, withdraw consent, or close your account.',
    defaultVersion: '1.0.0',
    defaultUpdated: 'December 2026',
    sections: [
      {
        id: 'access-export',
        heading: '1. Access & Data Portability',
        paragraphs: [
          'Signed-in users can review their active consent history and export a copy of their personal data directly from Privacy Settings.',
        ],
      },
      {
        id: 'account-closure',
        heading: '2. Consent Withdrawal & Account Closure',
        paragraphs: [
          'You may manage optional consents or request account closure at any time through Privacy Settings or by contacting supportloopiaz@zenvevet.com.',
        ],
      },
    ],
  },
  TERMS_AND_CONDITIONS: {
    key: 'TERMS_AND_CONDITIONS',
    tab: 'terms-and-conditions',
    title: 'Terms & Conditions',
    subtitle: 'Terms governing use of the Loopiaz film crew and talent platform.',
    defaultVersion: '1.0.0',
    defaultUpdated: 'December 2026',
    sections: [
      {
        id: 'platform-use',
        heading: '1. Acceptable Use',
        paragraphs: [
          'Members are responsible for the accuracy of their portfolio credits, showreel links, and casting briefs, and agree not to misuse platform messaging or send unsolicited spam.',
        ],
      },
      {
        id: 'plans-billing',
        heading: '2. Free Pages & Paid Plans',
        paragraphs: [
          'Core Loopiaz portfolio pages are free forever. Optional paid studio and workspace plans are governed by the pricing terms displayed at checkout.',
        ],
      },
    ],
  },
};
