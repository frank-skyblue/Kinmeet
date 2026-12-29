import React, { useState } from "react";
import { Link } from "react-router-dom";
import { getPhotoUrl } from "../../services/api";
import { primaryActionClass } from "../../constants/ui";
import type { Connection } from "../../types";
import ActionMenu, { type ActionMenuItem } from "../common/ActionMenu";
import CountryFlag from "../common/CountryFlag";

const formatLongDate = (iso: string): string => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString(undefined, {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
};

const LocationPinIcon: React.FC<{ className?: string }> = ({
  className = "h-3.5 w-3.5",
}) => (
  <svg
    className={className}
    fill="none"
    stroke="currentColor"
    strokeWidth={1.8}
    strokeLinecap="round"
    strokeLinejoin="round"
    viewBox="0 0 24 24"
    aria-hidden
  >
    <path d="M12 21s-6.5-5.4-6.5-10.5a6.5 6.5 0 1 1 13 0C18.5 15.6 12 21 12 21Z" />
    <circle cx="12" cy="10.5" r="2.3" />
  </svg>
);

const MessageBubbleIcon: React.FC<{ className?: string }> = ({
  className = "h-4 w-4",
}) => (
  <svg
    className={className}
    fill="none"
    stroke="currentColor"
    strokeWidth={1.8}
    strokeLinecap="round"
    strokeLinejoin="round"
    viewBox="0 0 24 24"
    aria-hidden
  >
    <path d="M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
  </svg>
);

const AVATAR_TONES = [
  "bg-kin-coral-100 text-kin-coral-800",
  "bg-kin-teal-100 text-kin-teal-700",
];

const getAvatarTone = (id: string): string =>
  AVATAR_TONES[id.charCodeAt(id.length - 1) % AVATAR_TONES.length] ??
  AVATAR_TONES[0];

type KinCardProps = {
  connection: Connection;
  onOpenProfile: () => void;
  onMessage: () => void;
  menuItems: ActionMenuItem[];
};

const KinCard: React.FC<KinCardProps> = ({
  connection,
  onOpenProfile,
  onMessage,
  menuItems,
}) => {
  const [photoFailed, setPhotoFailed] = useState(false);
  const fullName = `${connection.firstName} ${connection.lastName}`;
  const currentProvince = connection.currentProvince?.trim() ?? "";
  const currentCountry = connection.currentCountry?.trim() ?? "";
  const hasLocation = currentProvince.length > 0 || currentCountry.length > 0;
  const languages = connection.languages.filter(
    (language) => language.trim().length > 0,
  );
  const connectedDate = connection.connectedAt
    ? formatLongDate(connection.connectedAt)
    : "";
  const initials =
    `${connection.firstName.charAt(0)}${connection.lastName.charAt(0)}`.toUpperCase() ||
    "?";
  return (
    <article className="relative grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2 rounded-kin border border-border bg-surface px-3.5 py-3 transition-shadow hover:shadow-kin-soft sm:gap-x-4 sm:px-4">
      <Link
        to={`/profile/${connection.username}`}
        aria-label={`View ${fullName}'s profile`}
        onClick={onOpenProfile}
        className="absolute inset-0 z-0 rounded-kin focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      />

      <div className="pointer-events-none self-start sm:self-center">
        {connection.photo && !photoFailed ? (
          <img
            src={getPhotoUrl(connection.photo)}
            alt=""
            className="h-11 w-11 rounded-full object-cover sm:h-14 sm:w-14"
            onError={() => setPhotoFailed(true)}
          />
        ) : (
          <div
            className={`flex h-11 w-11 items-center justify-center rounded-full font-montserrat text-sm font-semibold sm:h-14 sm:w-14 sm:text-base ${getAvatarTone(connection._id)}`}
            aria-hidden
          >
            {initials}
          </div>
        )}
      </div>

      <div className="pointer-events-none min-w-0">
        <h2 className="font-montserrat text-[15px] font-semibold leading-snug text-foreground wrap-break-word [overflow-wrap:anywhere] sm:text-base">
          <span
            className="mr-1.5 inline-block align-[-2px]"
            title={`Home country: ${connection.homeCountry}`}
          >
            <CountryFlag
              country={connection.homeCountry}
              className="block rounded-[2px]"
            />
            <span className="sr-only">
              Home country: {connection.homeCountry}
            </span>
          </span>
          {fullName}
        </h2>

        {hasLocation ? (
          <p className="mt-0.5 text-xs leading-snug text-muted font-inter wrap-break-word [overflow-wrap:anywhere]">
            <LocationPinIcon className="mr-1 inline-block h-3.5 w-3.5 align-middle" />
            {currentProvince ? (
              <span>
                {currentProvince}
                {currentCountry ? "," : ""}
              </span>
            ) : null}
            {currentProvince && currentCountry ? " " : null}
            {currentCountry ? (
              <span className="inline-flex max-w-full items-center gap-1.5 align-middle">
                <span className="min-w-0 wrap-break-word [overflow-wrap:anywhere]">
                  {currentCountry}
                </span>
              <CountryFlag
                  country={currentCountry}
                className="block rounded-[2px]"
              />
              </span>
            ) : null}
          </p>
        ) : null}

        {languages.length > 0 ? (
          <ul className="mt-1.5 flex min-w-0 flex-wrap gap-1">
            {languages.map((language) => (
              <li
                key={`${connection._id}-${language}`}
                className="max-w-full rounded-md bg-surface-muted px-1.5 py-0.5 text-[11px] leading-4 text-foreground/80 font-inter wrap-break-word [overflow-wrap:anywhere]"
              >
                {language}
              </li>
            ))}
          </ul>
        ) : null}

        {connectedDate ? (
          <p className="mt-1.5 text-xs text-muted font-inter">
            Connected on {connectedDate}
          </p>
        ) : null}
      </div>

      <div className="pointer-events-none relative flex shrink-0 items-center justify-end gap-1.5 sm:gap-2">
        <button
          type="button"
          onClick={onMessage}
          className={`${primaryActionClass} relative z-10 pointer-events-auto inline-flex h-10 w-10 items-center justify-center rounded-xl p-0 text-sm font-semibold font-montserrat shadow-xs transition cursor-pointer hover:shadow-kin-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:h-10.5 sm:w-auto sm:min-w-26 sm:gap-1.5 sm:px-3`}
          aria-label={`Message ${fullName}`}
        >
          <MessageBubbleIcon className="h-4 w-4 shrink-0" />
          <span className="hidden sm:inline">Message</span>
        </button>

        <div className="pointer-events-auto relative h-10 w-10 shrink-0">
          <ActionMenu
            placement="auto"
            className="left-0 top-0 [&_svg]:rotate-90"
            label={`More actions for ${fullName}`}
            items={menuItems}
          />
        </div>
      </div>
    </article>
  );
};

export default KinCard;
