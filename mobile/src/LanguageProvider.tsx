import React, { createContext, useContext, useState } from "react";
import { translations, Language } from "./locales";

type LanguageContextType = {
  lang: Language;
  setLang: (lang: Language) => void;
  // Updated to accept variables like { name: "Shihab" }
  t: (key: keyof typeof translations["en"], params?: Record<string, string | number>) => string;
};

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLang] = useState<Language>("en");

  const t = (key: keyof typeof translations["en"], params?: Record<string, string | number>) => {
    let text = translations[lang][key] || translations["en"][key] || key;
    
    // Replace {{name}} with actual values
    if (params) {
      Object.keys(params).forEach((param) => {
        text = text.replace(`{{${param}}}`, String(params[param]));
      });
    }
    return text;
  };

  return (
    <LanguageContext.Provider value={{ lang, setLang, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) throw new Error("useLanguage must be used within LanguageProvider");
  return context;
}
