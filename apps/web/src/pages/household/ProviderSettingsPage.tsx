import type { MeResponse } from "@fitnessflare/schema";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { adminKeys, saveProviderSettings, useProviderSettings } from "../../api/admin";
import { useOnline } from "../../api/useOnline";
import { SignedInFrame } from "../../shell/SignedInFrame";
import { strings } from "../../strings";
import { AdminOnly } from "./AdminOnly";
import {
  type ProviderSettingsChange,
  ProviderSettingsScreen,
  type ProviderSettingsStatus,
} from "./ProviderSettingsScreen";

function ProviderSettings({ me }: { me: MeResponse }) {
  const queryClient = useQueryClient();
  const online = useOnline();
  const settings = useProviderSettings(me.member.id);
  const [status, setStatus] = useState<ProviderSettingsStatus>("ready");

  const save = async (change: ProviderSettingsChange) => {
    setStatus(change.usdaKey === null ? "removing" : "saving");
    try {
      const saved = await saveProviderSettings(change);
      queryClient.setQueryData(adminKeys.providers(me.member.id), saved);
      setStatus("saved");
    } catch {
      setStatus("failed");
    }
  };

  return (
    <ProviderSettingsScreen
      // A new form when the settings arrive or are saved: the key box empties
      // and the contact box shows what is stored.
      key={settings.data ? `${settings.data.updatedAt}-${settings.data.usdaKey.state}` : "none"}
      settings={settings.data ?? (settings.isError ? "failed" : "loading")}
      status={status}
      offline={!online}
      onSave={(change) => void save(change)}
      onRetry={() => void settings.refetch()}
    />
  );
}

/**
 * The food providers' settings (after T1.9): the approved screen, connected.
 * For the owner and admins, under More. Once a USDA key is saved here, the
 * search asks USDA too.
 */
export function ProviderSettingsPage() {
  return (
    <SignedInFrame
      place="more"
      title={strings.providerSettings.title}
      back={{ label: strings.more.title, target: { to: "/more" } }}
    >
      {(me) => (
        <AdminOnly me={me}>
          <ProviderSettings me={me} />
        </AdminOnly>
      )}
    </SignedInFrame>
  );
}
