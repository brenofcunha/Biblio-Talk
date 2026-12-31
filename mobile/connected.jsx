import React, { useState, useEffect } from "react";
import { View, TextInput, Pressable } from "react-native-web";
import { Heart, MessageCircle, Eye, EyeOff, Trash2, Flag } from "lucide-react";
import { request } from "./client";
const send = (path, data, method = "POST") =>
  request(path, { method, body: data ? JSON.stringify(data) : undefined });
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const statuses = {
  tbr: "Quero ler",
  reading: "Lendo",
  read: "Lido",
  abandoned: "Abandonado",
};
const row = {
  flexDirection: "row",
  alignItems: "center",
  gap: 10,
  flexWrap: "wrap",
};
function normalizeUsername(raw) {
  return String(raw || "")
    .trim()
    .replace(/^@+/, "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[\s.-]+/g, "_")
    .replace(/[^a-z0-9_]/g, "")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function extractToken(raw, queryKey) {
  const s = String(raw || "").trim();
  if (!s) return "";
  const urlMatch = s.match(/https?:\/\/\S+/);
  if (urlMatch) {
    try {
      const fromUrl = new URL(urlMatch[0]).searchParams.get(queryKey);
      if (fromUrl) return fromUrl.trim();
    } catch {}
  }
  const paramMatch = s.match(new RegExp(queryKey + "=([A-Za-z0-9_-]+)"));
  if (paramMatch) return paramMatch[1].trim();
  return s.replace(/\s+/g, "");
}

export function Signup({
  personalize,
  registration,
  mode,
  Mode,
  email,
  E,
  title,
  text,
  btn,
  input,
  Err,
  c,
  initialToken = "",
  initialNotice = "",
}) {
  const [name, N] = useState(""),
    [pass, P] = useState(""),
    [passConfirm, PC] = useState(""),
    [showPass, setShowPass] = useState(false),
    [code, C] = useState(initialToken),
    [msg, M] = useState(initialNotice),
    [isSuccessMsg, setIsSuccessMsg] = useState(false),
    [conflict, setConflict] = useState(false),
    [showCodeInput, setShowCodeInput] = useState(Boolean(initialToken)),
    [copied, setCopied] = useState(false),
    [busy, B] = useState(false);

  useEffect(() => {
    if (initialToken) {
      C(initialToken);
      setShowCodeInput(true);
    }
  }, [initialToken]);

  useEffect(() => {
    if (initialNotice) {
      M(initialNotice);
      setIsSuccessMsg(false);
    }
  }, [initialNotice]);

  useEffect(() => {
    setConflict(false);
    setShowPass(false);
    if (mode !== "signup") {
      P("");
      PC("");
    }
  }, [mode]);

  const signup = mode === "signup";
  const reset = mode === "reset";
  const cleanName = normalizeUsername(name);
  const nameChanged =
    Boolean(name.trim()) && cleanName && cleanName !== name.trim();

  async function pasteCode(queryKey) {
    try {
      if (!navigator?.clipboard?.readText) {
        M("Toque no campo abaixo e use Colar (Ctrl+V).");
        setIsSuccessMsg(false);
        return;
      }
      const clip = await navigator.clipboard.readText();
      const extracted = extractToken(clip, queryKey);
      if (!extracted) {
        M("Nenhum código ou link encontrado na área de transferência.");
        setIsSuccessMsg(false);
        return;
      }
      C(extracted);
      setShowCodeInput(true);
      setIsSuccessMsg(true);
      M("Código colado! Continue abaixo.");
    } catch {
      M("Permita acesso à área de transferência ou cole manualmente no campo abaixo.");
      setIsSuccessMsg(false);
    }
  }

  async function copyCode(queryKey) {
    const token = extractToken(code, queryKey);
    if (!token) return;
    try {
      await navigator?.clipboard?.writeText(token);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  }

  function openRecovery(targetMode) {
    setConflict(false);
    M("");
    setIsSuccessMsg(false);
    P("");
    PC("");
    if (targetMode === "reset" && !initialToken) {
      setShowCodeInput(false);
    }
    Mode(targetMode);
  }

  async function act(kind) {
    if (busy) return;
    B(true);
    M("");
    setIsSuccessMsg(false);
    setConflict(false);
    try {
      if (kind === "verify") {
        const token = extractToken(code, "verifyToken");
        if (!token)
          throw Error("Cole o código ou o link de confirmação recebido por e-mail.");
        await send("/auth/email/verify", { token });
        Err("E-mail confirmado com sucesso! Agora entre com sua senha.");
        Mode("login");
        return;
      }
      if (kind === "reset") {
        const token = extractToken(code, "resetToken");
        if (token) {
          if (pass.length < 8)
            throw Error("A nova senha precisa ter pelo menos 8 caracteres.");
          if (passConfirm && pass !== passConfirm)
            throw Error("As duas senhas não conferem.");
          await send("/auth/password/reset-confirm", {
            token,
            password: pass,
          });
          P("");
          PC("");
          C("");
          Err("Senha redefinida com sucesso! Entre com a nova senha.");
          Mode("login");
          return;
        }
        if (!email.trim()) throw Error("Informe o e-mail da sua conta.");
        if (!EMAIL_RE.test(email.trim()))
          throw Error("Informe um e-mail válido.");
        await send("/auth/password/reset-request", { email: email.trim() });
        setShowCodeInput(true);
        setIsSuccessMsg(true);
        M(
          "Enviamos o link e o código de verificação para seu e-mail (confira também o spam). Você pode abrir o link direto ou usar o botão Colar código abaixo.",
        );
        return;
      }
      if (!email.trim()) throw Error("Informe o e-mail.");
      if (!EMAIL_RE.test(email.trim()))
        throw Error("Informe um e-mail válido.");
      if (kind === "resend") {
        await send("/auth/email/verify-request", { email: email.trim() });
        setIsSuccessMsg(true);
        M(
          "Se esta conta ainda estiver aguardando confirmação, enviamos um novo código e link. Confira sua caixa de entrada e o spam.",
        );
        return;
      }
      if (kind === "recover_both") {
        await Promise.allSettled([
          send("/auth/password/reset-request", { email: email.trim() }),
          send("/auth/email/verify-request", { email: email.trim() }),
        ]);
        setShowCodeInput(true);
        setIsSuccessMsg(true);
        M(
          "Enviamos as instruções de recuperação para " +
            email.trim() +
            " (redefinição de senha e ativação de e-mail, se pendente). Confira a caixa de entrada e o spam.",
        );
        return;
      }
      if (!name.trim() || !pass) throw Error("Preencha usuário e senha.");
      if (!/^[a-z0-9_]{3,30}$/.test(cleanName)) {
        throw Error(
          "Use de 3 a 30 caracteres no nome de usuário (apenas letras sem acento, números opcionais ou _).",
        );
      }
      if (pass.length < 8) {
        throw Error("A senha precisa ter pelo menos 8 caracteres.");
      }
      const r = await send("/auth/register", {
        username: cleanName,
        email: email.trim(),
        password: pass,
      });
      P("");
      PC("");
      personalize(cleanName, r?.emailSent !== false);
      setIsSuccessMsg(r?.emailSent !== false);
      M(
        r?.emailSent === false
          ? "Conta criada, mas o envio falhou. Tente reenviar abaixo."
          : "Conta criada! Abra o link enviado ao seu e-mail ou cole o código de verificação abaixo.",
      );
    } catch (e) {
      const errMsg = e?.message || "Tente novamente.";
      M(errMsg);
      setIsSuccessMsg(false);
      if (
        kind === "signup" &&
        /cadastrado|existente|em uso|conflict/i.test(errMsg)
      ) {
        setConflict(true);
      }
    } finally {
      B(false);
    }
  }

  const recoveryTabs = !signup ? (
    <View
      accessibilityRole="tablist"
      accessibilityLabel="Opções de recuperação"
      style={{ flexDirection: "row", gap: 8 }}
    >
      {[
        ["reset", "Redefinir senha"],
        ["verify", "Ativar e-mail"],
      ].map(([key, label]) => {
        const active = mode === key;
        return (
          <Pressable
            key={key}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => openRecovery(key)}
            style={{
              flex: 1,
              paddingVertical: 11,
              paddingHorizontal: 10,
              borderRadius: 22,
              alignItems: "center",
              borderWidth: 1,
              borderColor: active ? c.verde : c.linha,
              backgroundColor: active ? c.verde : c.card,
            }}
          >
            {text(label, 14, active ? c.sobre : c.verde)}
          </Pressable>
        );
      })}
    </View>
  ) : null;

  const passwordField = (placeholder, value, onChangeText, onSubmitEditing, label) => (
    <View style={{ position: "relative", justifyContent: "center" }}>
      <TextInput
        style={[input, { paddingRight: 52 }]}
        accessibilityLabel={label}
        placeholder={placeholder}
        placeholderTextColor={c.suave}
        secureTextEntry={!showPass}
        autoComplete="new-password"
        value={value}
        onChangeText={onChangeText}
        onSubmitEditing={onSubmitEditing}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={showPass ? "Ocultar senha" : "Mostrar senha"}
        onPress={() => setShowPass((v) => !v)}
        style={{
          position: "absolute",
          right: 6,
          width: 44,
          height: 44,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {showPass ? (
          <EyeOff size={20} color={c.suave} />
        ) : (
          <Eye size={20} color={c.suave} />
        )}
      </Pressable>
    </View>
  );

  const codeActions = (queryKey) => (
    <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
      <Pressable
        accessibilityRole="button"
        onPress={() => pasteCode(queryKey)}
        style={{
          paddingVertical: 8,
          paddingHorizontal: 14,
          borderRadius: 20,
          borderWidth: 1,
          borderColor: c.verde,
          backgroundColor: c.card,
        }}
      >
        {text("Colar código", 13, c.verde)}
      </Pressable>
      {!!code.trim() && (
        <Pressable
          accessibilityRole="button"
          onPress={() => copyCode(queryKey)}
          style={{
            paddingVertical: 8,
            paddingHorizontal: 14,
            borderRadius: 20,
            borderWidth: 1,
            borderColor: c.linha,
            backgroundColor: c.card,
          }}
        >
          {text(copied ? "Código copiado!" : "Copiar código", 13, c.texto)}
        </Pressable>
      )}
    </View>
  );

  return (
    <View style={{ gap: 16 }}>
      {title(signup ? "Crie sua conta" : "Recuperar conta", 28, true)}
      {recoveryTabs}
      {text(
        signup
          ? "Após confirmar o e-mail e entrar, você personaliza o Lume."
          : reset
            ? code.trim()
              ? "Escolha uma nova senha para voltar a acessar sua conta."
              : "Esqueceu a senha ou já tem cadastro? Informe seu e-mail para receber o link e o código de recuperação."
            : "Criou a conta e ainda não ativou o e-mail? Reenvie abaixo ou cole o código recebido no e-mail.",
      )}

      {signup && (
        <View style={{ gap: 6 }}>
          <TextInput
            style={input}
            accessibilityLabel="Nome de usuário"
            placeholder="Nome de usuário (ex.: breno ou maria_leitora)"
            placeholderTextColor={c.suave}
            autoCapitalize="none"
            autoCorrect={false}
            value={name}
            onChangeText={(v) => {
              if (conflict) setConflict(false);
              N(v);
            }}
          />
          {text(
            nameChanged
              ? `Será salvo como @${cleanName} (números não são obrigatórios).`
              : "3 a 30 caracteres: letras sem acento, números (opcional) ou _.",
            13,
            nameChanged ? c.verde : c.suave,
          )}
        </View>
      )}

      {(!reset || !code.trim()) && (
        <TextInput
          style={input}
          accessibilityLabel="E-mail da conta"
          placeholder="E-mail da conta"
          placeholderTextColor={c.suave}
          autoCapitalize="none"
          keyboardType="email-address"
          value={email}
          onChangeText={(v) => {
            if (conflict) setConflict(false);
            E(v);
          }}
        />
      )}

      {signup ? (
        passwordField(
          "Senha (mínimo 8 caracteres)",
          pass,
          P,
          () => act("signup"),
          "Senha",
        )
      ) : reset ? (
        <>
          {showCodeInput && (
            <View style={{ gap: 8 }}>
              <TextInput
                style={input}
                accessibilityLabel="Código ou link de redefinição"
                placeholder="Cole o código ou o link de redefinição"
                placeholderTextColor={c.suave}
                value={code}
                onChangeText={C}
              />
              {codeActions("resetToken")}
            </View>
          )}
          {!!code.trim() && (
            <>
              {passwordField(
                "Nova senha (mínimo 8 caracteres)",
                pass,
                P,
                undefined,
                "Nova senha",
              )}
              {passwordField(
                "Confirmar nova senha",
                passConfirm,
                PC,
                () => act("reset"),
                "Confirmar nova senha",
              )}
            </>
          )}
        </>
      ) : (
        <View style={{ gap: 8 }}>
          <TextInput
            style={input}
            accessibilityLabel="Código ou link de confirmação"
            placeholder="Cole o código ou o link de confirmação"
            placeholderTextColor={c.suave}
            value={code}
            onChangeText={C}
            onSubmitEditing={() => act("verify")}
          />
          {codeActions("verifyToken")}
        </View>
      )}

      {!!msg && text(msg, 14, isSuccessMsg ? c.verde : c.texto)}

      {conflict && (
        <View
          style={{
            borderRadius: 20,
            padding: 16,
            backgroundColor: c.card,
            borderWidth: 1,
            borderColor: c.verde,
            gap: 10,
          }}
        >
          {title("Esta conta já existe", 18)}
          {text(
            "Você pode recuperar o acesso imediatamente redefinindo a senha ou reenviando a confirmação para este e-mail.",
            14,
          )}
          {btn("Recuperar minha conta", () => openRecovery("reset"))}
          {btn("Ativar / reenviar confirmação", () => openRecovery("verify"), true)}
          {btn("Voltar e entrar com este e-mail", () => {
            Err("");
            Mode("login");
          }, true)}
        </View>
      )}

      {busy ? (
        text("Aguarde…")
      ) : (
        <>
          {signup
            ? !conflict && btn("Cadastrar", () => act("signup"))
            : reset
              ? code.trim()
                ? btn("Salvar nova senha", () => act("reset"))
                : (
                  <>
                    {btn("Enviar link de recuperação", () => act("reset"))}
                    {btn(
                      "Enviar recuperação + confirmação de e-mail",
                      () => act("recover_both"),
                      true,
                    )}
                    {!showCodeInput && (
                      <Pressable onPress={() => setShowCodeInput(true)}>
                        {text("Já recebi o link ou código", 14, c.verde)}
                      </Pressable>
                    )}
                  </>
                )
              : (
                <>
                  {code.trim()
                    ? btn("Confirmar e-mail agora", () => act("verify"))
                    : btn("Reenviar link de confirmação", () => act("resend"))}
                  {code.trim()
                    ? btn("Reenviar link de confirmação", () => act("resend"), true)
                    : null}
                </>
              )}
          {btn("Voltar ao login", () => Mode("login"), true)}
        </>
      )}
    </View>
  );
}
export function Actions({
  revealSpoilers,
  user,
  post,
  c,
  text,
  btn,
  input,
  enter,
}) {
  const note = post.source === "note",
    isReview = post.source === "review",
    path = "/" + (note ? "notes" : "logs") + "/" + post.id;
  const key = "lume.like." + user?.id + path;
  const [liked, L] = useState(() => {
    try {
      return window.deviceStore.getItem(key) === "1";
    } catch {
      return false;
    }
  });
  const [count, K] = useState(post.likesCount || 0),
    [open, O] = useState(false),
    [comments, A] = useState(null),
    [draft, D] = useState(""),
    [msg, M] = useState(""),
    [busy, B] = useState(false),
    [spoiler, S] = useState(false),
    [modTarget, setModTarget] = useState(null),
    [modReason, setModReason] = useState(""),
    [modBusy, setModBusy] = useState(false),
    [reportTarget, setReportTarget] = useState(null),
    [reportReason, setReportReason] = useState("spoiler"),
    [reportDetails, setReportDetails] = useState(""),
    [reportBusy, setReportBusy] = useState(false);
  const isAdmin = user?.role === "admin";
  const reportReasons = [
    ["spoiler", "Spoiler sem aviso"],
    ["abuse", "Conteúdo abusivo"],
    ["spam", "Spam"],
    ["other", "Outro"],
  ];
  async function submitReport() {
    if (!user) return enter();
    if (!reportTarget || reportBusy) return;
    setReportBusy(true);
    M("");
    try {
      await send("/reports", {
        targetType: reportTarget.type,
        targetId: reportTarget.id,
        reason: reportReason,
        details: reportDetails.trim() || undefined,
      });
      setReportTarget(null);
      setReportDetails("");
      setReportReason("spoiler");
      M("Denúncia enviada para análise.");
    } catch (e) {
      M(e?.message || "Não foi possível enviar a denúncia.");
    } finally {
      setReportBusy(false);
    }
  }
  const reportBox = reportTarget ? (
    <View
      style={{
        gap: 8,
        padding: 12,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: c.linha,
        backgroundColor: c.fundo,
      }}
    >
      {text("Denunciar conteúdo para análise da moderação:", 13, c.texto)}
      <View style={[row, { gap: 6 }]}>
        {reportReasons.map(([rk, label]) => (
          <Pressable
            key={rk}
            accessibilityRole="button"
            accessibilityState={{ selected: reportReason === rk }}
            onPress={() => setReportReason(rk)}
            style={{
              paddingVertical: 7,
              paddingHorizontal: 11,
              borderRadius: 16,
              borderWidth: 1,
              borderColor: reportReason === rk ? c.verde : c.linha,
              backgroundColor: reportReason === rk ? c.verde : c.card,
            }}
          >
            {text(label, 12, reportReason === rk ? c.sobre : c.texto)}
          </Pressable>
        ))}
      </View>
      <TextInput
        style={[input, { padding: 10, fontSize: 14 }]}
        placeholder="Detalhes (opcional)"
        placeholderTextColor={c.suave}
        maxLength={500}
        editable={!reportBusy}
        value={reportDetails}
        onChangeText={setReportDetails}
      />
      <View style={[row, { justifyContent: "flex-end" }]}>
        <Pressable
          accessibilityRole="button"
          disabled={reportBusy}
          onPress={() => {
            setReportTarget(null);
            setReportDetails("");
          }}
          style={{
            paddingVertical: 8,
            paddingHorizontal: 12,
            borderRadius: 16,
            borderWidth: 1,
            borderColor: c.linha,
          }}
        >
          {text("Cancelar", 13, c.suave)}
        </Pressable>
        <Pressable
          accessibilityRole="button"
          disabled={reportBusy}
          onPress={submitReport}
          style={{
            paddingVertical: 8,
            paddingHorizontal: 14,
            borderRadius: 16,
            backgroundColor: c.verde,
            opacity: reportBusy ? 0.6 : 1,
          }}
        >
          {text(reportBusy ? "Enviando…" : "Enviar denúncia", 13, c.sobre)}
        </Pressable>
      </View>
    </View>
  ) : null;
  if (isReview) {
    return (
      <View style={{ gap: 8 }}>
        <View style={[row, { justifyContent: "space-between" }]}>
          {text("Resenha publicada", 13)}
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              if (!user) return enter();
              setReportTarget(
                reportTarget?.id === post.id
                  ? null
                  : { type: "review", id: post.id },
              );
            }}
            style={[row, { minHeight: 36, gap: 5 }]}
          >
            <Flag size={15} color={c.suave} />
            {text("Denunciar", 13, c.suave)}
          </Pressable>
        </View>
        {reportBox}
        {!!msg && text(msg, 13, c.verde)}
      </View>
    );
  }
  async function moderateComment(commentId) {
    if (!isAdmin || !commentId || modBusy) return;
    setModBusy(true);
    M("");
    try {
      await send(
        "/admin/comments/" + encodeURIComponent(commentId),
        modReason.trim() ? { reason: modReason.trim() } : {},
        "DELETE",
      );
      A((old) => (old || []).filter((x) => x.id !== commentId));
      setModTarget(null);
      setModReason("");
      M("Comentário removido pela moderação.");
    } catch (e) {
      M(e?.message || "Não foi possível remover o comentário.");
    } finally {
      setModBusy(false);
    }
  }
  async function run(kind) {
    if (!user) return enter();
    if (busy) return;
    B(true);
    M("");
    try {
      if (kind === "like") {
        await send(path + "/like", null, liked ? "DELETE" : "POST");
        L(!liked);
        K(Math.max(0, count + (liked ? -1 : 1)));
        try {
          window.deviceStore.setItem(key, liked ? "0" : "1");
        } catch {}
        return;
      }
      if (kind === "send") {
        if (!draft.trim()) throw Error("Escreva seu comentário.");
        const result = await send(
          path + "/comments",
          note
            ? { content: draft.trim(), hasSpoiler: spoiler }
            : { commentText: draft.trim() },
        );
        A((old) => [
          ...(old || []),
          {
            ...result,
            username: user.username,
            content: draft.trim(),
            hasSpoiler: spoiler,
          },
        ]);
        D("");
        S(false);
        return;
      }
      if (open) {
        O(false);
        return;
      }
      const list = await request(path + "/comments");
      A(list || []);
      O(true);
    } catch (e) {
      M(e.message);
    } finally {
      B(false);
    }
  }
  return (
    <View style={{ gap: 10 }}>
      <View style={row}>
        <Pressable
          accessibilityRole="button"
          onPress={() => run("like")}
          style={[row, { minHeight: 42 }]}
        >
          <Heart
            size={20}
            color={liked ? "#CA614B" : c.verde}
            fill={liked ? "#CA614B" : "none"}
          />
          {text((liked ? "Descurtir" : "Curtir") + " · " + count, 14, c.verde)}
        </Pressable>
        <Pressable
          accessibilityRole="button"
          style={[row, { minHeight: 42 }]}
          onPress={() => run("open")}
        >
          <MessageCircle size={20} color={c.verde} />
          {text(
            (open ? "Fechar" : "Comentários") +
              " · " +
              (comments?.length ?? post.commentsCount ?? 0),
            14,
            c.verde,
          )}
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Denunciar publicação"
          style={[row, { minHeight: 42, gap: 5 }]}
          onPress={() => {
            if (!user) return enter();
            setReportTarget(
              reportTarget?.id === post.id
                ? null
                : { type: note ? "note" : "log", id: post.id },
            );
          }}
        >
          <Flag size={16} color={c.suave} />
          {text("Denunciar", 13, c.suave)}
        </Pressable>
      </View>
      {reportTarget && reportTarget.id === post.id && reportBox}
      {open && (
        <>
          {!comments?.length && text("Seja o primeiro a comentar.")}
          {comments?.map((v, i) => (
            <View key={v.id || i} style={{ gap: 4 }}>
              <View
                style={[
                  row,
                  { justifyContent: "space-between", flexWrap: "nowrap" },
                ]}
              >
                {text(
                  v.username
                    ? "@" + v.username
                    : v.userId === user?.id
                      ? "Você"
                      : "Leitor",
                  13,
                  c.verde,
                )}
                <View style={[row, { gap: 4 }]}>
                  {v.id && (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Denunciar comentário"
                      onPress={() => {
                        if (!user) return enter();
                        setReportTarget(
                          reportTarget?.id === v.id
                            ? null
                            : {
                                type: note ? "note_comment" : "comment",
                                id: v.id,
                              },
                        );
                      }}
                      style={{ padding: 6, borderRadius: 10 }}
                    >
                      <Flag size={14} color={c.suave} />
                    </Pressable>
                  )}
                  {isAdmin && v.id && (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Moderar comentário"
                      onPress={() => {
                        setModReason("");
                        setModTarget(modTarget === v.id ? null : v.id);
                      }}
                      style={{
                        padding: 6,
                        borderRadius: 10,
                        opacity: modTarget === v.id ? 1 : 0.7,
                      }}
                    >
                      <Trash2 size={15} color={c.suave} />
                    </Pressable>
                  )}
                </View>
              </View>
              {v.hasSpoiler && !revealSpoilers ? (
                <Pressable
                  onPress={() =>
                    A(
                      comments.map((x) =>
                        x === v ? { ...x, hasSpoiler: false } : x,
                      ),
                    )
                  }
                >
                  {text("Revelar spoiler")}
                </Pressable>
              ) : (
                text(v.content || v.commentText, 15, c.texto)
              )}
              {reportTarget && reportTarget.id === v.id && reportBox}
              {isAdmin && modTarget === v.id && (
                <View
                  style={{
                    gap: 8,
                    marginTop: 4,
                    padding: 10,
                    borderRadius: 14,
                    borderWidth: 1,
                    borderColor: c.linha,
                    backgroundColor: c.fundo,
                  }}
                >
                  {text("Remover este comentário da visualização pública?", 13, c.texto)}
                  <TextInput
                    style={[input, { padding: 10, fontSize: 14 }]}
                    placeholder="Motivo da remoção (opcional)"
                    placeholderTextColor={c.suave}
                    maxLength={500}
                    editable={!modBusy}
                    value={modReason}
                    onChangeText={setModReason}
                  />
                  <View style={[row, { justifyContent: "flex-end" }]}>
                    <Pressable
                      accessibilityRole="button"
                      disabled={modBusy}
                      onPress={() => {
                        setModTarget(null);
                        setModReason("");
                      }}
                      style={{
                        paddingVertical: 8,
                        paddingHorizontal: 12,
                        borderRadius: 16,
                        borderWidth: 1,
                        borderColor: c.linha,
                      }}
                    >
                      {text("Cancelar", 13, c.suave)}
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      disabled={modBusy}
                      onPress={() => moderateComment(v.id)}
                      style={{
                        paddingVertical: 8,
                        paddingHorizontal: 14,
                        borderRadius: 16,
                        backgroundColor: "#b84b39",
                        opacity: modBusy ? 0.6 : 1,
                      }}
                    >
                      {text(modBusy ? "Removendo…" : "Remover", 13, "#fff")}
                    </Pressable>
                  </View>
                </View>
              )}
            </View>
          ))}
          <TextInput
            style={input}
            multiline
            placeholder="Escreva um comentário"
            value={draft}
            onChangeText={D}
          />
          {note ? (
            <Pressable onPress={() => S(!spoiler)}>
              {text(spoiler ? "✓ Contém spoiler" : "Marcar spoiler")}
            </Pressable>
          ) : (
            text("Evite spoilers. O comentário será público.", 13)
          )}
          {btn("Enviar comentário", () => run("send"))}
        </>
      )}
      {(busy || msg) && text(busy ? "Aguarde…" : msg)}
    </View>
  );
}
function Pills({ c, text, current, select }) {
  return (
    <View style={row}>
      {Object.entries(statuses).map(([id, label]) => (
        <Pressable
          key={id}
          onPress={() => select(id)}
          style={{
            backgroundColor: current === id ? c.verde : c.card,
            borderWidth: 1,
            borderColor: c.linha,
            borderRadius: 24,
            padding: 10,
          }}
        >
          {text(label, 14, current === id ? c.sobre : c.verde)}
        </Pressable>
      ))}
    </View>
  );
}
export function Save({ b, c, text, current, refresh }) {
  const [open, O] = useState(false),
    [msg, M] = useState(""),
    [busy, B] = useState(false);
  async function select(status) {
    if (
      busy ||
      (!status && !confirm("Remover este livro da estante da conta?"))
    )
      return;
    B(true);
    try {
      if (status) await send("/shelf/", { bookId: b.id, status }, "PUT");
      else await send("/shelf/" + b.id, null, "DELETE");
      M(status ? "Salvo em " + statuses[status] : "Removido");
      O(false);
      refresh?.();
    } catch (e) {
      M(e.message);
    } finally {
      B(false);
    }
  }
  return (
    <View style={{ gap: 8 }}>
      <Pressable style={{ padding: 8 }} onPress={() => O(!open)}>
        {text(
          open
            ? "Cancelar"
            : current
              ? "Alterar status"
              : "＋ Salvar na estante",
          15,
          c.verde,
        )}
      </Pressable>
      {open && (
        <>
          <Pills {...{ c, text, current, select }} />
          {current && (
            <Pressable onPress={() => select(null)}>
              {text("Remover da estante")}
            </Pressable>
          )}
        </>
      )}
      {(busy || msg) && text(busy ? "Salvando…" : msg)}
    </View>
  );
}
export function Library({
  user,
  book,
  text,
  title,
  c,
  btn,
  filter,
  exclude = [],
}) {
  const status =
      Object.keys(statuses).find((k) => statuses[k] === filter) || "",
    [items, I] = useState([]),
    [msg, M] = useState(""),
    [rev, R] = useState(0),
    [limit, L] = useState(8);
  useEffect(() => {
    const ac = new AbortController(),
      opts = { signal: ac.signal };
    I([]);
    M("Buscando sua estante…");
    async function load() {
      const list =
        (await request(
          "/users/" +
            encodeURIComponent(user.username) +
            "/shelf" +
            (status ? "?status=" + status : ""),
          opts,
        )) || [];
      if (ac.signal.aborted) return;
      const rows = await Promise.all(
        list.slice(0, limit).map(async (v) => {
          if (v.book?.title) return v.book;
          try {
            const d = await request(
              "/books/" + encodeURIComponent(v.bookId),
              opts,
            );
            return d.book || d;
          } catch {
            return { id: v.bookId, title: "Dados indisponíveis", authors: [] };
          }
        }),
      );
      if (!ac.signal.aborted) {
        I(rows);
        M(
          !list.length
            ? "Nenhum livro nesta estante."
            : list.length > limit
              ? "more"
              : "",
        );
      }
    }
    load().catch((e) => {
      if (!ac.signal.aborted) M(e.message);
    });
    return () => ac.abort();
  }, [status, rev, limit, user.id]);
  return (
    <>
      {items
        .filter((b) => !exclude.includes(b.id))
        .map((b) => (
          <View key={b.id}>
            {book(b)}
            <Save
              b={b}
              c={c}
              text={text}
              current={status}
              refresh={() => R((x) => x + 1)}
            />
          </View>
        ))}
      {msg === "more"
        ? btn("Ver mais", () => L(limit + 8), true)
        : !!msg && !(exclude.length && msg.startsWith("Nenhum")) && text(msg)}
      <Pressable onPress={() => R((x) => x + 1)}>
        {text("Atualizar estante", 14, c.verde)}
      </Pressable>
    </>
  );
}
