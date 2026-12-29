import type { CurrencyCode, SupportedLanguage } from './types';

export interface LanguageOption {
  code: SupportedLanguage;
  name: string;
  nativeName: string;
  greeting: string;
  regionHint: string;
}

export const LANGUAGE_OPTIONS: LanguageOption[] = [
  { code: 'en', name: 'English', nativeName: 'English', greeting: 'Welcome back', regionHint: 'International' },
  { code: 'sn', name: 'Shona', nativeName: 'ChiShona', greeting: 'Mauya zvakare', regionHint: 'Zimbabwe' },
  { code: 'nd', name: 'Ndebele', nativeName: 'IsiNdebele', greeting: 'Wamkelekile futhi', regionHint: 'Zimbabwe' },
  { code: 'xh', name: 'Xhosa', nativeName: 'IsiXhosa', greeting: 'Wamkelekile kwakhona', regionHint: 'Southern Africa' },
  { code: 'sw', name: 'Swahili', nativeName: 'Kiswahili', greeting: 'Karibu tena', regionHint: 'East Africa' },
  { code: 'fr', name: 'French', nativeName: 'Français', greeting: 'Bon retour', regionHint: 'Francophone Africa' },
  { code: 'pt', name: 'Portuguese', nativeName: 'Português', greeting: 'Bem-vindo de volta', regionHint: 'Lusophone Africa' },
  { code: 'zu', name: 'Zulu', nativeName: 'IsiZulu', greeting: 'Siyakwamukela futhi', regionHint: 'Southern Africa' },
];

export interface Translations {
  dashboard: string;
  sendMoney: string;
  receiveMoney: string;
  scanQr: string;
  generateQr: string;
  transactions: string;
  vault: string;
  accounts: string;
  bankDetails: string;
  vaultChats: string;
  merchantIntegration: string;
  bankCard: string;
  notifications: string;
  settings: string;
  harmzyAi: string;
  totalBalance: string;
  quickActions: string;
  recentActivity: string;
  viewAll: string;
  lockVault: string;
  unlockVault: string;
  signOut: string;
  askHarmzy: string;
  securityNote: string;
  sandboxBanner: string;
  welcomeSub: string;
  noTransactions: string;
  searchPlaceholder: string;
  createAccount: string;
}

const TRANSLATIONS: Record<SupportedLanguage, Translations> = {
  en: {
    dashboard: 'Dashboard',
    sendMoney: 'Send Money',
    receiveMoney: 'Receive Money',
    scanQr: 'Scan QR',
    generateQr: 'Generate QR',
    transactions: 'History',
    vault: 'Banking Vault',
    accounts: 'Bank Accounts',
    bankDetails: 'Bank Details',
    vaultChats: 'Vault Chats',
    merchantIntegration: 'Merchant Setup',
    bankCard: 'Bank Card',
    notifications: 'Notifications',
    settings: 'Settings',
    harmzyAi: 'Harmzy AI',
    totalBalance: 'Available Balances',
    quickActions: 'Quick Actions',
    recentActivity: 'Recent Transactions',
    viewAll: 'View all',
    lockVault: 'Lock Vault',
    unlockVault: 'Unlock Vault',
    signOut: 'Sign Out',
    askHarmzy: 'Ask Harmzy about your balance, history, or tips...',
    securityNote: 'QR codes carry only signed payment references — never PINs or passwords.',
    sandboxBanner: 'QR Banking by MUGZ TECH — USD & ZWG multi-currency accounts protected by your vault.',
    welcomeSub: 'Secure QR payments and protected multi-currency accounts.',
    noTransactions: 'No transactions yet. Scan or generate a QR code to get started.',
    searchPlaceholder: 'Search recipient, reference, or note...',
    createAccount: 'Open Account',
  },
  sn: {
    dashboard: 'Dhashibhodhi',
    sendMoney: 'Tumira Mari',
    receiveMoney: 'Gamuchira Mari',
    scanQr: 'Skena QR',
    generateQr: 'Gadzira QR',
    transactions: 'Nhoroondo',
    vault: 'Vhauti yeBhangi',
    accounts: 'MaAkaundi',
    bankDetails: 'Zvakadzama zveBhangi',
    vaultChats: 'Hurukuro dzeVhauti',
    merchantIntegration: 'Zvitoro & API',
    bankCard: 'Kadhi reBhangi',
    notifications: 'Zviziviso',
    settings: 'Zvirongwa',
    harmzyAi: 'Harmzy AI',
    totalBalance: 'Mari Iripo',
    quickActions: 'Zviito Zvikuru',
    recentActivity: 'Kutengesa Kwazvino',
    viewAll: 'Ona zvese',
    lockVault: 'Kiya Vhauti',
    unlockVault: 'Vhura Vhauti',
    signOut: 'Buda',
    askHarmzy: 'Bvunza Harmzy nezvemari yako kana mazano...',
    securityNote: 'MaQR code ane nhamba yekubhadhara chete — haana PIN kana password.',
    sandboxBanner: 'QR Banking naMUGZ TECH — USD neZWG dzakachengetedzwa muvhauti.',
    welcomeSub: 'Kubhadhara kwakachengetedzeka neQR nemari dzakasiyana.',
    noTransactions: 'Hapana zviitiko zvinoratidzwa parizvino. Skena kana kugadzira QR.',
    searchPlaceholder: 'Tsvaga zita, nhamba, kana chinyorwa...',
    createAccount: 'Vhura Akaundi',
  },
  nd: {
    dashboard: 'Ideshibhodi',
    sendMoney: 'Thumela Imali',
    receiveMoney: 'Yamukela Imali',
    scanQr: 'Skena i-QR',
    generateQr: 'Dala i-QR',
    transactions: 'Umlando',
    vault: 'IVolti Yebhange',
    accounts: 'Ama-akhawunti',
    bankDetails: 'Imininingwane Yebhange',
    vaultChats: 'Izingxoxo ZeVolti',
    merchantIntegration: 'Umthengisi & API',
    bankCard: 'Ikhadi Lebhange',
    notifications: 'Izaziso',
    settings: 'Izilungiselelo',
    harmzyAi: 'Harmzy AI',
    totalBalance: 'Imali Ekhona',
    quickActions: 'Izenzo Ezisheshayo',
    recentActivity: 'Imisebenzi Yakamuva',
    viewAll: 'Bona konke',
    lockVault: 'Khiya iVolti',
    unlockVault: 'Vula iVolti',
    signOut: 'Phuma',
    askHarmzy: 'Buza uHarmzy ngebhalansi yakho kumbe amacebo...',
    securityNote: 'Ama-QR code aphethe inkomba yokukhokha kuphela — hatshi i-PIN.',
    sandboxBanner: 'QR Banking nguMUGZ TECH — USD leZWG.',
    welcomeSub: 'Izinkokhelo ze-QR ezivikelekileyo lama-akhawunti emali eziningi.',
    noTransactions: 'Akukho okwenziweyo okwamanje. Skena noma dala i-QR.',
    searchPlaceholder: 'Dinga igama noma inkomba...',
    createAccount: 'Vula i-Akhawunti',
  },
  xh: {
    dashboard: 'Ibhodi Yolawulo',
    sendMoney: 'Thumela Imali',
    receiveMoney: 'Fumana Imali',
    scanQr: 'Skena i-QR',
    generateQr: 'Yenza i-QR',
    transactions: 'Imbali',
    vault: 'Indawo Yokugcina',
    accounts: 'Ii-akhawunti',
    bankDetails: 'Iinkcukacha Zebhanki',
    vaultChats: 'Iincoko ze-Vault',
    merchantIntegration: 'Umrhwebi & API',
    bankCard: 'Ikhadi Lebhanki',
    notifications: 'Izaziso',
    settings: 'Izicwangciso',
    harmzyAi: 'Harmzy AI',
    totalBalance: 'Imali Ekhoyo',
    quickActions: 'Izenzo Ezikhawulezayo',
    recentActivity: 'Intengiselwano Yakutshanje',
    viewAll: 'Jonga konke',
    lockVault: 'Tshixa i-Vault',
    unlockVault: 'Vula i-Vault',
    signOut: 'Phuma',
    askHarmzy: 'Buza uHarmzy ngebhalansi yakho okanye iingcebiso...',
    securityNote: 'Iikhowudi ze-QR zineenkcukacha zokuhlawula ezisayiniweyo kuphela — hayi i-PIN.',
    sandboxBanner: 'QR Banking nguMUGZ TECH — ii-akhawunti ze-USD ne-ZWG eziqala ku-0.00 ngaphandle kwemali yomgunyathi.',
    welcomeSub: 'Iintlawulo ze-QR ezikhuselekileyo kunye nee-akhawunti zeemali ezahlukeneyo.',
    noTransactions: 'Akukho ntengiselwano okwangoku. Skena okanye wenze ikhowudi ye-QR.',
    searchPlaceholder: 'Khangela igama okanye inombolo yesalathiso...',
    createAccount: 'Vula i-Akhawunti',
  },
  sw: {
    dashboard: 'Dashibodi',
    sendMoney: 'Tuma Pesa',
    receiveMoney: 'Pokea Pesa',
    scanQr: 'Changanua QR',
    generateQr: 'Tengeneza QR',
    transactions: 'Historia',
    vault: 'Kuba ya Benki',
    accounts: 'Akaunti',
    bankDetails: 'Maelezo ya Benki',
    vaultChats: 'Gumzo za Kuba',
    merchantIntegration: 'Mfanyabiashara',
    bankCard: 'Kadi ya Benki',
    notifications: 'Arifa',
    settings: 'Mipangilio',
    harmzyAi: 'Harmzy AI',
    totalBalance: 'Salio Linalopatikana',
    quickActions: 'Vitendo vya Haraka',
    recentActivity: 'Miamala ya Hivi Karibuni',
    viewAll: 'Ona yote',
    lockVault: 'Funga Kuba',
    unlockVault: 'Fungua Kuba',
    signOut: 'Toka',
    askHarmzy: 'Muulize Harmzy kuhusu salio lako au vidokezo...',
    securityNote: 'Misimbo ya QR ina kumbukumbu ya malipo tu — si PIN wala nenosiri.',
    sandboxBanner: 'QR Banking na MUGZ TECH — USD na ZWG.',
    welcomeSub: 'Malipo salama ya QR na akaunti za sarafu nyingi.',
    noTransactions: 'Hakuna miamala bado. Changanua au tengeneza msimbo wa QR.',
    searchPlaceholder: 'Tafuta mpokeaji, kumbukumbu, au maelezo...',
    createAccount: 'Fungua Akaunti',
  },
  fr: {
    dashboard: 'Tableau de bord',
    sendMoney: 'Envoyer',
    receiveMoney: 'Recevoir',
    scanQr: 'Scanner QR',
    generateQr: 'Générer QR',
    transactions: 'Historique',
    vault: 'Coffre bancaire',
    accounts: 'Comptes',
    bankDetails: 'Coordonnées bancaires',
    vaultChats: 'Discussions coffre',
    merchantIntegration: 'Marchand & API',
    bankCard: 'Carte bancaire',
    notifications: 'Notifications',
    settings: 'Paramètres',
    harmzyAi: 'Harmzy AI',
    totalBalance: 'Soldes disponibles',
    quickActions: 'Actions rapides',
    recentActivity: 'Transactions récentes',
    viewAll: 'Tout voir',
    lockVault: 'Verrouiller',
    unlockVault: 'Déverrouiller',
    signOut: 'Déconnexion',
    askHarmzy: 'Interrogez Harmzy sur votre solde ou vos dépenses...',
    securityNote: 'Les QR codes contiennent uniquement une référence signée, jamais de PIN.',
    sandboxBanner: 'QR Banking par MUGZ TECH — comptes USD et ZWG.',
    welcomeSub: 'Paiements QR sécurisés et comptes multi-devises.',
    noTransactions: 'Aucune transaction. Scannez ou générez un QR code.',
    searchPlaceholder: 'Rechercher un bénéficiaire ou une référence...',
    createAccount: 'Ouvrir un compte',
  },
  pt: {
    dashboard: 'Painel',
    sendMoney: 'Enviar',
    receiveMoney: 'Receber',
    scanQr: 'Ler QR',
    generateQr: 'Gerar QR',
    transactions: 'Histórico',
    vault: 'Cofre Bancário',
    accounts: 'Contas',
    bankDetails: 'Dados bancários',
    vaultChats: 'Conversas cofre',
    merchantIntegration: 'Comerciante',
    bankCard: 'Cartão Bancário',
    notifications: 'Notificações',
    settings: 'Definições',
    harmzyAi: 'Harmzy AI',
    totalBalance: 'Saldos disponíveis',
    quickActions: 'Ações rápidas',
    recentActivity: 'Transações recentes',
    viewAll: 'Ver tudo',
    lockVault: 'Bloquear Cofre',
    unlockVault: 'Desbloquear',
    signOut: 'Sair',
    askHarmzy: 'Pergunte ao Harmzy sobre o seu saldo ou dicas...',
    securityNote: 'Os códigos QR contêm apenas referência assinada — nunca PIN.',
    sandboxBanner: 'QR Banking da MUGZ TECH — contas USD e ZWG.',
    welcomeSub: 'Pagamentos QR seguros e contas multimoeda.',
    noTransactions: 'Ainda sem transações. Leia ou gere um código QR.',
    searchPlaceholder: 'Procurar destinatário, referência ou nota...',
    createAccount: 'Abrir Conta',
  },
  zu: {
    dashboard: 'Ideshibhodi',
    sendMoney: 'Thumela Imali',
    receiveMoney: 'Yamukela Imali',
    scanQr: 'Skena i-QR',
    generateQr: 'Dala i-QR',
    transactions: 'Umlando',
    vault: 'Isisefo Sebhange',
    accounts: 'Ama-akhawunti',
    bankDetails: 'Imininingwane Yebhange',
    vaultChats: 'Izingxoxo Zesisefo',
    merchantIntegration: 'Umthengisi & API',
    bankCard: 'Ikhadi Lebhange',
    notifications: 'Izaziso',
    settings: 'Izilungiselelo',
    harmzyAi: 'Harmzy AI',
    totalBalance: 'Imali Ekhona',
    quickActions: 'Izenzo Ezisheshayo',
    recentActivity: 'Okwenzeke Muva',
    viewAll: 'Bona konke',
    lockVault: 'Khiya Isisefo',
    unlockVault: 'Vula Isisefo',
    signOut: 'Phuma',
    askHarmzy: 'Buza uHarmzy ngebhalansi yakho noma amacebo...',
    securityNote: 'Ama-QR code aqukethe inkomba yokukhokha kuphela — hhayi i-PIN.',
    sandboxBanner: 'QR Banking ngu-MUGZ TECH — USD neZWG.',
    welcomeSub: 'Izinkokhelo ze-QR eziphephile nama-akhawunti emali eziningi.',
    noTransactions: 'Azikho izinkokhelo okwamanje. Skena noma dala i-QR.',
    searchPlaceholder: 'Sesha umamukeli noma inkomba...',
    createAccount: 'Vula i-Akhawunti',
  },
};

export function getTranslations(lang: SupportedLanguage): Translations {
  return TRANSLATIONS[lang] || TRANSLATIONS.en;
}

export function formatMoney(amount: number, currency: CurrencyCode): string {
  const formatted = amount.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${currency} ${formatted}`;
}

export function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const min = Math.floor(diffMs / 60000);
  if (min < 1) return 'Just now';
  if (min < 60) return `${min}m ago`;
  const hrs = Math.floor(min / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}
