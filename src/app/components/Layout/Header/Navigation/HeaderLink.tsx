"use client";
import { useState, useEffect } from "react";
import NextLink from "next/link";
import { Link as LocaleLink } from "@/i18n/navigation";
import { usePathname } from "next/navigation";
import { HeaderType } from "@/app/types/menu";
import { isLocaleExcludedPath } from "@/i18n/excludedPaths";
import { useTranslations } from "next-intl";

// inline: put the "new" badge next to the label (dropdown lists) instead of
// floating it above the label, where it doesn't change the item's width.
const HeaderLink: React.FC<{ item: HeaderType; inline?: boolean }> = ({ item, inline }) => {
  const t = useTranslations("Header");
  const [submenuOpen, setSubmenuOpen] = useState(false);
  const path = usePathname(); // Get the current path from Next.js router
  const [isActive, setIsActive] = useState(false);

  // Check if the current path matches the link or any submenu link
  useEffect(() => {
    const isLinkActive = (path === item.href || (item.submenu && item.submenu.some(subItem => path === subItem.href))) ?? false;
    setIsActive(isLinkActive); // Ensure isLinkActive is always a boolean
  }, [path, item.href, item.submenu]);

  const handleMouseEnter = () => {
    if (item.submenu) {
      setSubmenuOpen(true);
    }
  };

  const handleMouseLeave = () => {
    setSubmenuOpen(false);
  };

  const Link = isLocaleExcludedPath(item.href) ? NextLink : LocaleLink;

  return (
    <div
      className="relative"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >

      <Link
        href={item.href}
        className={`text-lg flex items-center capitalized relative transition-colors duration-200 ${
          isActive
            ? "text-primary font-semibold"
            : "text-black hover:text-primary"
        }`}
      >
        {item.label}
        {item.isNew && (
          <span
            className={`${
              inline ? "ml-2" : "absolute -top-3.5 -right-5"
            } pointer-events-none rounded-full bg-red-500 px-1.5 py-[3px] text-[9px] font-bold uppercase leading-none tracking-wide text-white shadow-sm animate-pulse`}
          >
            {t("newBadge")}
          </span>
        )}
        {item.submenu && (
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="1.5em"
            height="1.5em"
            viewBox="0 0 24 24"
          >
            <path
              fill="none"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="1.5"
              d="m7 10l5 5l5-5"
            />
          </svg>
        )}
        {/* Active underline indicator */}
        {isActive && (
          <span className="absolute -bottom-1 left-0 right-0 h-0.5 rounded-full bg-primary" />
        )}
      </Link>

      {submenuOpen && (
        <div
          className="absolute py-2 left-0 mt-0.5 w-60 bg-white dark:bg-darklight shadow-lg rounded-lg z-50"
        >
            {item.submenu?.map((subItem, index) => {
              const isSubItemActive = path === subItem.href; // Check if the submenu item is active
              return (
                <Link
                  key={index}
                  href={subItem.href}
                  className={`block px-4 py-2 ${isSubItemActive
                      ? "bg-primary text-white"
                      : "text-midnight_text dark:text-white hover:bg-primary hover:text-white"
                    }`}
                >
                  {subItem.label}
                </Link>
              );
            })}
        </div>
      )}
    </div>
  );
};

export default HeaderLink;
