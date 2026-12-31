# Guardians on their own devices

Design for the Kamui keychain. 31 December 2026. Mockups use the keychain's real styles. It is now built in three pull requests, linked from [the issue](https://github.com/starknet-innovation/kamui/issues/274); screenshots of the built pages are in `built/`.

Where the code differs from this text, the code is right:

- The links are in the keychain (`keychain/src/guardian-links.ts`), not in the SDK, so there is no new public API.
- An acceptance carries the friend's key and no signature. The friend's page checks that the wallet can approve, and the code covers the key.
- After a recovery the account page already points at the owners from before, with a Remove for each. Nothing was added there.
- "Check again" is under the steps, not in the bar: with three buttons in it, the bar covered the steps on a small phone.
- The guardian's page offers "Back" only once the answer was shared or copied, because leaving forgets it.
- Some texts are shorter or more exact. A friend is told that they cannot move anything, not that they cannot see it: an account on Starknet is public.

## The problem

1. **Recovery.** Guardians must reach the threshold in one browser. Two people with their own wallets cannot recover an account.
2. **Setup.** A guardian can only be added from the owner's own browser, because the page needs the wallet there. A friend on another device cannot be added at all.

The contract has neither limit. An approval is a signature over a hash that anyone can compute, and anyone may send the recovery with several of them.

## What was checked

On a local devnet, with the contracts and SDK of `main` at 9653bb9: three guardians (two Starknet wallets, one Ethereum), threshold 2, each signing apart from the others.

| Tried | Answer of the account |
|---|---|
| One good approval, or the other, in a call that is not sent | `Guardians: below threshold` |
| Signed by a stranger, for another key, for another time, or garbled | `Guardians: bad approval` |
| The same guardian twice | `Guardians: duplicate approval` |
| An empty guardian slot | `Guardians: unknown guardian` |
| Both, 20 hours after signing | Accepted, sent, and finalized 7 days later |
| The same approvals after the start | `Guardians: recovery pending`, and the hash is another one |

So `below threshold` for a single approval means "this signature is good, more are needed". The page can check each answer when it arrives, with a free call and no server.

**No change to the contracts, the backend or its API.** The keychain gets one new page path, `/guardian`.

## The three journeys

### 1. The person who lost access

![Recovery](recover-en.png)

It starts at "Recover with a guardian" on the sign-in page. The device makes the new key and saves it **before** the link can be shared. The answer of a guardian is another link: opening it in this browser adds the approval, and pasting it works everywhere else. The last approval starts the recovery. If the page is closed at any step, "Continue the guardian recovery" on the sign-in page returns to the same screen.

It ends in the account page, with the next thing to do: the lost devices are still owners until somebody removes them.

### 2. The guardian who approves

![Guardian](guardian-en.png)

The page reads the account itself and signs. It ends when the answer is shared; a guardian has nothing to do in the seven days.

### 3. Adding a friend as a guardian

![Invitation](invite-en.png)

The invitation holds only the account address, so one link serves several friends. The friend's wallet signs the same test message the page asks for today, and the answer carries their key. It ends when the owner comes back after 48 hours and finishes. The friend is told so, because until then they are not a guardian.

An owner who still has access sees the recovery on the account page and can cancel it, as today.

## When each button works

Four rules:

1. **A disabled button always has the reason above it.** If nothing the person does or waits for on this page would enable it, it is not shown.
2. **While an action runs, every button is disabled** and a line says what is happening, as today. A second click does nothing.
3. **Each button checks again when it is pressed**, with a fresh read of the account. A page may have been open for hours.
4. **A button that waits for a time turns on by itself.** The page looks at the chain's time when the moment comes and when the tab comes back into view.

| Screen | Button | Works when | Until then | After it is pressed |
|---|---|---|---|---|
| Name the account | Find the guardians | The field is not empty | Disabled, `hintAddress` | Disabled while it reads. A wrong address says so and gives the button back |
| Ask your guardians | Share the request | The key is saved and the request is ready | The page is not drawn yet | Becomes "Share it again". Closing the share menu without sending changes nothing |
| Ask your guardians | Approve with a wallet on this device | This browser has a wallet and approvals are missing | Not shown | Disabled until the wallet answers. Closing the prompt gives it back |
| Ask your guardians | Add the answer | The paste field is not empty | Disabled | Adds it, or says what is wrong and keeps the text |
| Ask your guardians | Stop asking | Always, but not while the recovery starts | Disabled | Asks for confirmation, because it deletes the key |
| Last approval in | None: it starts alone | | All disabled, "Starting the recovery" | Opens "Recovery in progress" |
| Kamui cannot pay yet | Try again | The wait in the refusal is over. If the refusal gives no wait, at once | Disabled, `hintRetry` with the time | Starts. If the approvals end before the wait does, "Ask again" is shown instead |
| Time ran out | Ask again | 12 hours since the last start, if there was one | `recoveryTooSoon` in its place | New code, and every guardian approves again |
| Recovery in progress | Complete the recovery | The block time passed the seven days | Disabled, `hintWait`, the date in step 2 | Disabled while it is sent, then the account page |
| Recovery in progress | Give up this recovery | Always | | Asks for confirmation, as today |
| Seven more days passed | Clear and start over, as today | At once | | Back to the first screen |
| Guardian | Approve with {wallet} | The account was read, the request is alive and the box is ticked | Disabled, `hintTick` | Disabled, `hintWallet`. Closing the prompt gives it back, with the tick |
| Guardian | The box | The code is on the screen | Not shown | Reloading the page, or another request, clears it |
| Guardian | Send the answer | The approval is signed | Not shown | Becomes "Send it again", with `answerShared` |
| Friend | Accept with {wallet} | The account was read and has room for a guardian | Not shown | Disabled, `hintWallet` |
| Owner | Share the invitation | Fewer than eight guardians | Not shown, as today | Stays, for the next friend |
| Owner | Add as a guardian | The answer is good and the box is ticked | Disabled, `hintTick` | Disabled while it is sent, then the account page |
| Owner | Finish: adding... | 48 hours passed | A line with the date, as today | Disabled while it is sent |

The wait in a refusal comes from the backend's `retry-after`, which today's recovery page does not read yet.

Two things differ from today. "Complete the recovery" is now in sight and disabled during the seven days; today it appears only at the end. And the page says the last day to complete it, which today it does not.

"Approve" for an app's request, which waits until the request was read to the end, is not touched. The guardian's page uses the box instead, because what matters there is the call.

## Clicks

Inside Kamui, from the recovery page. Wallet prompts and the share menu are apart.

| Who | Today | Proposed |
|---|---|---|
| Asking, guardian in the same browser | 2 | 2 |
| Asking, 2 guardians elsewhere | not possible | 4: find, share, open each answer. One more after seven days |
| Asking, when the answers are pasted | not possible | 6: a paste is a field and a button |
| Each guardian | not possible | 3: tick, approve, send |
| Inviting: owner | not possible | 5, then "Finish" after 48 hours as today |
| Inviting: friend | not possible | 2: accept, send |

Wallet prompts for a guardian: two (connect and sign). An Ethereum guardian signs twice today, a statement to learn its key and then the approval. The approval alone reveals the key, so one signature is enough.

## Times

| What | Length | Set by | On the page |
|---|---|---|---|
| Life of a request | 24 h less 10 min, from the latest block's time | Contract: at most 24 h (`MAX_APPROVAL_VALIDITY`). The 10 minutes cover clocks that differ, since the backend checks the same limit with its own | Time left and the exact time |
| Last moment to approve or start | 5 min before that | Keychain, so the transaction can land | Buttons go, "Time ran out" shows |
| Between two starts | 12 h | Contract | As today, before anyone is asked to sign |
| Wait after the start | 7 days | Contract | As today |
| Time to complete it | 7 days more | Contract | As today |
| Adding a guardian, changing the threshold | 48 h | Contract | As today |
| Finishing that proposal | 14 days once ready | Contract | As today |
| Invitation | Does not end | It gives no power: the owner decides | Nothing |

- Time left is rounded **down** (`timeLeft`), and a wait is rounded up. `inWords` rounds hours up, so it must not be used for a deadline.
- Both are measured with the chain's clock, never only with the device's.
- Exact times in a shared message carry the time zone, because the reader may be in another one.
- The page reads the account again when an answer is added, when the tab comes back into view and before the start. One read is enough: if the recovery hash is not the saved one, the owners, the guardians, the threshold or the nonce changed.

Today a request lives for 1 hour, which is enough in one browser and too short between people.

## Safety

- **The main risk is a stranger who poses as the owner.** The page tells the guardian to call first, on a number they already had, and the button works only after a tick. This lowers the risk; it does not remove it. The seven days and an owner's cancel stay as the last line.
- **The code** is 16 digits from the recovery hash, so it covers the account, the new key, the time and the guardian set. Digits read the same in every language. Sixteen are about 53 bits: with fewer, somebody could search for another key with the same code within the day.
- For an invitation the code comes from the friend's key, so nobody who sees the link can take their place.
- **The guardian's page trusts nothing in the link but the account, the new key and the time.** It first checks that the account runs a known Kamui class, then reads the hash. Without that check a false account contract could return the hash of somebody else's account.
- No name or text from the link is shown: the sender controls it.
- The link's data is in the fragment, which browsers do not send to the server, and leaves the address bar at once, as in `/connect`. An answer is not a secret: it only works for that key. A request does tell whoever has it that the account is being recovered.
- An approval cannot be taken back before its time ends. The guardian's page says so.

## Links

`/guardian#<kind>.<data>`, with four kinds: request, approval, invitation, acceptance. Data is base64url with a version, the network and a checksum. A request takes about 95 characters and an approval at most about 230, so both fit in any chat and in a QR code. The paste field takes the whole message and finds the link inside it.

## Errors

![Errors](errors-en.png)

| Where | What happened | Text | What is kept |
|---|---|---|---|
| Guardian | No wallet in this browser (a chat's own browser, a phone) | `eNoWallet` | The link, with a button to copy it |
| Guardian | Another wallet or another account in it | `eNotGuardian` | The page |
| Guardian | Prompt closed | `eDeclined` | The page and the tick |
| Guardian | Wallet on another network | `walletOnOtherNetwork`, as today | The page |
| Guardian | Wallet that signs with several keys | `walletCannotGuard`, as today | The page |
| Guardian | Request ended | `eLinkExpired` | Nothing |
| Guardian | Owners, guardians or nonce changed | `eLinkStale` | Nothing |
| Guardian | Recovery already started | `recoveryInFlight`, as today | Nothing |
| Asking | Answer opened in another browser | `eElsewhere` | The answer, with a button to copy it |
| Asking | Text cut or changed | `eUnreadable` | Every approval so far |
| Asking | The request pasted as an answer | `eWrongKind` | Every approval so far |
| Asking | Answer to an earlier request | `eOtherRequest` | Every approval so far |
| Asking | `bad approval`, `unknown guardian` | `eBadAnswer` | Every other approval |
| Asking | Same answer twice | `eAlreadyAdded`, as a status | Every approval |
| Asking | Deadline passed (`approval expired`) | `eRequestEnded` | The key; new code and new approvals |
| Asking | Hash changed, nothing pending | `eAccountChanged` | The key; new code and new approvals |
| Asking | Hash changed and this device's key is pending | None: it opens "Recovery in progress" | The key |
| Asking | Less than 12 hours since the last start | `recoveryTooSoon`, as today | No request is made |
| Asking | Kamui does not pay now (`FUNDING_CAP`, `ACCOUNT_FUNDING_CAP`, `SPENDING_PAUSED`, `RATE_LIMITED`, `RELAYER_*`) | Today's sentence, then `eNotStarted` | **Key and approvals** |
| Asking | The same, with a wait longer than the time left | Today's sentence, then `eWaitPastDeadline` | The key |
| Asking | No answer after sending | `recoveryNotShownYet`, as today | The key |
| Asking | Starknet cannot be read | `rpcError`, as today. Not called a bad answer | The answer, to try again |
| Asking | Key not saved | `eStorage` | Nothing was shared |
| Any | Link for another network | `eOtherNetwork` | The link |
| Any | Newer link format | `eNewer` | The link |

**One rule changes.** Today a refusal by the backend deletes the new key, because asking again costs one click. With approvals from other people it must not: the key and the approvals stay until the deadline.

`GUARDIAN_REFUSED` gives no reason. The free call right before the send does, so the page can name it.

## Other cases

| Case | What happens |
|---|---|
| The page is closed or the phone restarts | "Continue the guardian recovery" on the sign-in page returns to the approvals already added |
| Two tabs add an answer at once | One lock in storage; approvals are joined by guardian, never replaced |
| Two answers in one paste | Both are added |
| More answers than needed | The start uses the ones that arrived; a later one says a recovery is in progress |
| A guardian is in the asking browser too | "Approve with a wallet on this device" counts with the others |
| The wallet appears as two extensions | One guardian, one approval, as today |
| Guardians with other weights | The page adds weights instead of counting people |
| The owner turns out to have access | Any owner cancels, as today. Before the start, "Stop asking" |
| An answer opens where someone else is signed in | `eElsewhere`; their account is not touched |
| An app's request was waiting in that tab | It stays, and shows after |
| No share menu (many desktop browsers) | "Copy the link" in its place |
| Safari deletes storage after seven days of use without a visit | **A risk today too, because the wait is seven days.** The page asks for a visit on day six, and each visit moves that date |
| An older tab or a rollback reads the new record | It has the fields of today, so it waits until the approvals end and then lets the key go |
| The user does not know their account address | It is in the invitation, in each guardian's chat |
| A second guardian is added and the threshold is still 1 | `thresholdHint`: any of them could start alone |
| The friend is already an owner or a guardian | Today's sentences |
| Eight guardians already | No invite button, as today |
| Owners change during the 48 hours | The proposal ends, as today; the friend's answer still works to propose again |

## Work, in order

1. **Links:** make and read the four links, and the code. Pure functions with tests, in the keychain.
2. **Recovery:** request, guardian's page, answers, start.
3. **Invitation:** from the account page.

Each is one pull request with its own tests: the cases above in Chrome, Firefox and WebKit, the three languages, right to left, and phone and popup sizes. Then a real run on Sepolia with two people and two devices.

Left out on purpose: a mailbox on Kamui's server, so an answer arrives alone. It would save each guardian one click and the owner one per answer, but adds a service that stores data. Also left out: a passkey as the new key, a calendar reminder, and names for guardians.

**Not verified:** the texts in Arabic have not been read by a native speaker. The links have not been tried in WhatsApp, Telegram or a wallet's own browser. No real phone has shown these pages.

## Texts

New texts, `{x}` is a value the page fills in. Everything else the pages say exists today.

| Key | Where | English | Español | العربية |
|---|---|---|---|---|
| `recoverIntro` | Recover page, instead of today's introduction | If you lost every owner of your account, its guardians can give you a new one. Type the address of your account. It is in the invitation you sent your guardians. | Si perdiste a todos los propietarios de tu cuenta, sus guardianes pueden darte uno nuevo. Escribe la dirección de tu cuenta. Está en la invitación que enviaste a tus guardianes. | إذا فقدت كل مالكي حسابك، يستطيع أوصياؤه أن يمنحوك مالكًا جديدًا. اكتب عنوان حسابك. تجده في الدعوة التي أرسلتها إلى أوصيائك. |
| `askTitle` | Heading of the request page | Ask your guardians | Pide ayuda a tus guardianes | اطلب من أوصيائك |
| `askIntro` | Under it | Send them the link and call them. Each one approves on their own device and sends you an answer. | Envíales el enlace y llámalos. Cada uno aprueba en su propio dispositivo y te manda una respuesta. | أرسل إليهم الرابط واتصل بهم. يوافق كل منهم على جهازه ويرسل إليك إجابة. |
| `approvalsCount` | Progress, every guardian weighs 1 | {n} of {threshold} approvals | {n} de {threshold} aprobaciones | الموافقات: {n} من {threshold} |
| `approvalsWeight` | Progress, guardians with other weights | Approvals add up to {weight} of {threshold} | Las aprobaciones suman {weight} de {threshold} | مجموع أوزان الموافقات: {weight} من {threshold} |
| `guardianApproved` | A row that is done | Guardian {n}: {kind}, approved | Guardián {n}: {kind}, aprobó | الوصي {n}: {kind}، وافق |
| `guardianWaiting` | A row that is not | Guardian {n}: {kind}, no answer yet | Guardián {n}: {kind}, sin respuesta | الوصي {n}: {kind}، لا إجابة بعد |
| `codeLabel` | Over the code, on both devices | Check this code by phone | Comparen este código por teléfono | طابقا هذا الرمز عبر الهاتف |
| `codeAsker` | Under it, on this device | Read it to each guardian on a call. They must see the same one. | Léeselo a cada guardián por llamada. Debe ver el mismo. | اقرأه لكل وصي في مكالمة. يجب أن يرى الرمز نفسه. |
| `timeToStart` | The deadline | All approvals must be here within {left} (by {time}). | Todas las aprobaciones deben llegar en {left} (hasta {time}). | يجب أن تصل كل الموافقات خلال {left} (قبل {time}). |
| `shareRequest` | Main button | Share the request | Compartir la solicitud | مشاركة الطلب |
| `shareAgain` | The same button once it was used | Share it again | Compartirla de nuevo | مشاركته مرة أخرى |
| `copyLink` | Where the browser has no share menu | Copy the link | Copiar el enlace | نسخ الرابط |
| `linkCopied` | Status line | Link copied. | Enlace copiado. | تم نسخ الرابط. |
| `requestMessage` | What the share menu sends, before the link | I lost access to my Kamui account and need your approval as my guardian. Please call me before you approve. The link works until {time}: | Perdí el acceso a mi cuenta de Kamui y necesito tu aprobación como mi guardián. Por favor llámame antes de aprobar. El enlace sirve hasta {time}: | فقدت الوصول إلى حسابي في Kamui وأحتاج إلى موافقتك بصفتك وصيًا عليه. من فضلك اتصل بي قبل أن توافق. يعمل الرابط حتى {time}: |
| `approveHere` | A guardian wallet in this same browser | Approve with a wallet on this device | Aprobar con una billetera de este dispositivo | الموافقة بمحفظة على هذا الجهاز |
| `pasteLabel` | Field, when the answer does not open here | Paste an answer | Pega una respuesta | ألصق إجابة |
| `addAnswer` | Its button | Add the answer | Agregar la respuesta | إضافة الإجابة |
| `answerAdded` | Status line | Approval added. | Aprobación agregada. | أُضيفت الموافقة. |
| `startsAlone` | Note | The recovery starts by itself with the last approval. | La recuperación inicia sola con la última aprobación. | تبدأ الاستعادة تلقائيًا مع آخر موافقة. |
| `approveTitle` | Heading of the guardian's page | Someone asks you to recover their account | Alguien te pide recuperar su cuenta | يطلب منك شخص استعادة حسابه |
| `approveAccount` | Under it | Account {account} | Cuenta {account} | الحساب {account} |
| `approveWarn` | Warning, always visible | Call the person first, on a number you already had. Whoever sent this link gets control of the account. | Llama primero a la persona, a un número que ya tenías. Quien envió este enlace obtiene el control de la cuenta. | اتصل بالشخص أولًا على رقم لديك من قبل. من أرسل هذا الرابط سيحصل على التحكم في الحساب. |
| `codeGuardian` | Under the code | The person reads it from their own screen. If one digit is different, do not approve. | La persona lo lee en su propia pantalla. Si cambia un solo dígito, no apruebes. | يقرؤه الشخص من شاشته. إذا اختلف رقم واحد، فلا توافق. |
| `spokeTick` | Box to tick before the button works | We talked and the code is the same | Hablamos y el código es el mismo | تحدثنا والرمز هو نفسه |
| `approveWith` | One button per wallet found | Approve with {wallet} | Aprobar con {wallet} | الموافقة باستخدام {wallet} |
| `approveEffect` | Note | After enough approvals there are seven days in which an owner can cancel. Your wallet does not pay and does not give access to anything of yours. | Con suficientes aprobaciones empiezan siete días en los que un propietario puede cancelar. Tu billetera no paga nada ni da acceso a nada tuyo. | بعد عدد كافٍ من الموافقات تبدأ سبعة أيام يستطيع فيها أي مالك الإلغاء. محفظتك لا تدفع شيئًا ولا تمنح الوصول إلى أي شيء يخصك. |
| `approvedTitle` | Heading after signing | Now send your answer | Ahora envía tu respuesta | الآن أرسل إجابتك |
| `approvedText` | Under it | Your approval counts only when it reaches the device that asked. It works until {time} and cannot be taken back before then. | Tu aprobación solo cuenta cuando llega al dispositivo que la pidió. Sirve hasta {time} y no se puede retirar antes. | لا تُحتسب موافقتك إلا عندما تصل إلى الجهاز الذي طلبها. تعمل حتى {time} ولا يمكن سحبها قبل ذلك. |
| `sendAnswer` | Main button | Send the answer | Enviar la respuesta | إرسال الإجابة |
| `answerMessage` | What the share menu sends, before the link | I approved your recovery. Open this link in the browser where you asked for it: | Aprobé tu recuperación. Abre este enlace en el navegador donde la pediste: | وافقت على استعادة حسابك. افتح هذا الرابط في المتصفح الذي طلبتها منه: |
| `inviteButton` | Account page, Guardians | Invite a guardian | Invitar a un guardián | دعوة وصي |
| `inviteText` | Page it opens | Send this link to a person you trust. They need a Starknet or Ethereum wallet. You can send the same link to several people. | Envía este enlace a una persona de confianza. Necesita una billetera de Starknet o de Ethereum. Puedes enviar el mismo enlace a varias personas. | أرسل هذا الرابط إلى شخص تثق به. يحتاج إلى محفظة Starknet أو Ethereum. يمكنك إرسال الرابط نفسه إلى عدة أشخاص. |
| `shareInvite` | Main button | Share the invitation | Compartir la invitación | مشاركة الدعوة |
| `inviteMessage` | What the share menu sends, before the link | I would like you to be a guardian of my Kamui account {account}. If I lose access, you can help me get back in. Keep this message: it has the address of my account. | Quiero que seas guardián de mi cuenta de Kamui {account}. Si pierdo el acceso, puedes ayudarme a volver a entrar. Guarda este mensaje: tiene la dirección de mi cuenta. | أود أن تكون وصيًا على حسابي في Kamui {account}. إذا فقدت الوصول، يمكنك مساعدتي على العودة. احتفظ بهذه الرسالة: فيها عنوان حسابي. |
| `invitedTitle` | Heading, on the friend's device | Be a guardian of this account? | ¿Quieres ser guardián de esta cuenta? | هل تقبل أن تكون وصيًا على هذا الحساب؟ |
| `invitedText` | Under it | If its owner loses access, you can approve giving them a new key. You cannot see or move anything in the account. Use a wallet you will keep. | Si quien tiene la cuenta pierde el acceso, puedes aprobar que reciba una clave nueva. No puedes ver ni mover nada de la cuenta. Usa una billetera que vayas a conservar. | إذا فقد صاحب الحساب الوصول، يمكنك الموافقة على منحه مفتاحًا جديدًا. لا يمكنك رؤية أي شيء في الحساب أو نقله. استخدم محفظة ستحتفظ بها. |
| `acceptWith` | One button per wallet found | Accept with {wallet} | Aceptar con {wallet} | القبول باستخدام {wallet} |
| `acceptMessage` | What the share menu sends, before the link | I accept to be your guardian. Open this link where you are signed in to Kamui: | Acepto ser tu guardián. Abre este enlace donde tienes tu sesión de Kamui: | أقبل أن أكون وصيًا على حسابك. افتح هذا الرابط حيث سجّلت الدخول إلى Kamui: |
| `acceptedText` | Under "Now send your answer", after accepting | You become a guardian when the owner adds you and finishes it 48 hours later. Keep this wallet and this message. | Serás guardián cuando la persona te agregue y lo termine 48 horas después. Conserva esta billetera y este mensaje. | تصبح وصيًا عندما يضيفك صاحب الحساب ثم ينهي الإضافة بعد 48 ساعة. احتفظ بهذه المحفظة وبهذه الرسالة. |
| `codeFriend` | Under the code, on the friend's device | Read it to the person who invited you. They must see the same one. | Léeselo a quien te invitó. Debe ver el mismo. | اقرأه لمن دعاك. يجب أن يرى الرمز نفسه. |
| `addTitle` | Heading, back on the owner's device | Add this guardian? | ¿Agregar a este guardián? | هل تضيف هذا الوصي؟ |
| `addCode` | Under the code | Your guardian sees the same code. Compare it on a call, so nobody can take their place. | Tu guardián ve el mismo código. Compárenlo por llamada, para que nadie ocupe su lugar. | يرى الوصي الرمز نفسه. طابقاه في مكالمة حتى لا يحل أحد محله. |
| `addYes` | Main button | Add as a guardian | Agregar como guardián | إضافة وصي |
| `thresholdHint` | After a second guardian is added while one is enough | Any one of your {count} guardians can start a recovery alone. You can require more of them below. | Cualquiera de tus {count} guardianes puede iniciar una recuperación por su cuenta. Abajo puedes pedir que aprueben más. | يستطيع أي وصي من أوصيائك (العدد: {count}) بدء الاستعادة وحده. يمكنك أدناه اشتراط موافقة عدد أكبر. |
| `eNoWallet` | No wallet in this browser | This browser has no wallet. Copy the link and open it in the browser of your wallet app, or on the computer that has your wallet. | Este navegador no tiene ninguna billetera. Copia el enlace y ábrelo en el navegador de tu app de billetera, o en la computadora donde la tienes. | لا توجد محفظة في هذا المتصفح. انسخ الرابط وافتحه في متصفح تطبيق محفظتك، أو على الحاسوب الذي فيه محفظتك. |
| `eNotGuardian` | The wallet is not one of the guardians | This wallet is not a guardian of that account, so nothing was approved. If you have several accounts in {wallet}, choose the one you accepted with and try again. | Esta billetera no es guardiana de esa cuenta, así que no se aprobó nada. Si tienes varias cuentas en {wallet}, elige la que usaste al aceptar y vuelve a intentarlo. | هذه المحفظة ليست وصية على ذلك الحساب، لذا لم تتم الموافقة على شيء. إذا كانت لديك عدة حسابات في {wallet}، فاختر الحساب الذي قبلت به وحاول مرة أخرى. |
| `eDeclined` | The wallet prompt was closed | You did not sign, so nothing was approved. You can try again. | No firmaste, así que no se aprobó nada. Puedes volver a intentarlo. | لم توقّع، لذا لم تتم الموافقة على شيء. يمكنك المحاولة مرة أخرى. |
| `eLinkExpired` | The guardian opens it too late | This request ended at {time}. Ask the person to send a new one. | Esta solicitud terminó ({time}). Pide a la persona que envíe una nueva. | انتهى هذا الطلب: {time}. اطلب من الشخص إرسال طلب جديد. |
| `eRequestEnded` | The deadline passed on the asking device | Time ran out before enough approvals arrived. Nothing was started. Ask again: every guardian has to approve the new request. | Se acabó el tiempo antes de reunir las aprobaciones. No se inició nada. Pide de nuevo: cada guardián tiene que aprobar la solicitud nueva. | انتهى الوقت قبل وصول موافقات كافية. لم يبدأ شيء. اطلب من جديد: على كل وصي أن يوافق على الطلب الجديد. |
| `askAgain` | Its button | Ask again | Pedir de nuevo | الطلب من جديد |
| `eAccountChanged` | Owners or guardians changed since the request | The owners or guardians of the account changed, so these approvals no longer count. Ask again. | Cambiaron los propietarios o los guardianes de la cuenta, así que estas aprobaciones ya no cuentan. Pide de nuevo. | تغيّر مالكو الحساب أو أوصياؤه، لذا لم تعد هذه الموافقات محتسبة. اطلب من جديد. |
| `eLinkStale` | The same, on the guardian's device | The account changed after this request was made, so it can no longer be approved. Ask the person to send a new one. | La cuenta cambió después de esta solicitud, así que ya no se puede aprobar. Pide a la persona que envíe una nueva. | تغيّر الحساب بعد إنشاء هذا الطلب، لذا لم تعد الموافقة عليه ممكنة. اطلب من الشخص إرسال طلب جديد. |
| `eOtherRequest` | An answer to an earlier request | This answer is for an earlier request. Send that guardian the current link. | Esta respuesta es de una solicitud anterior. Envía a ese guardián el enlace actual. | هذه الإجابة لطلب سابق. أرسل إلى ذلك الوصي الرابط الحالي. |
| `eBadAnswer` | The account does not accept the signature | The account does not accept this approval. Ask that guardian to open the link and approve again. | La cuenta no acepta esta aprobación. Pide a ese guardián que abra el enlace y apruebe otra vez. | لا يقبل الحساب هذه الموافقة. اطلب من ذلك الوصي فتح الرابط والموافقة مرة أخرى. |
| `eUnreadable` | Cut or changed text | This is not a whole Kamui link. Copy the complete message and paste it again. | Esto no es un enlace completo de Kamui. Copia el mensaje completo y pégalo de nuevo. | هذا ليس رابط Kamui كاملًا. انسخ الرسالة كاملة وألصقها مرة أخرى. |
| `eWrongKind` | The request pasted where an answer goes | This is the request, not an answer. The answer is the message a guardian gets after approving. | Esta es la solicitud, no una respuesta. La respuesta es el mensaje que recibe el guardián después de aprobar. | هذا هو الطلب وليس إجابة. الإجابة هي الرسالة التي يحصل عليها الوصي بعد الموافقة. |
| `eAlreadyAdded` | The same answer twice (status line, not an error) | This guardian already approved. | Este guardián ya había aprobado. | سبق أن وافق هذا الوصي. |
| `eElsewhere` | An answer opened in another browser | This answer belongs in the browser that asked for the recovery. Copy it and paste it there. | Esta respuesta va en el navegador que pidió la recuperación. Cópiala y pégala ahí. | مكان هذه الإجابة هو المتصفح الذي طلب الاستعادة. انسخها وألصقها هناك. |
| `copyAnswer` | Its button | Copy the answer | Copiar la respuesta | نسخ الإجابة |
| `eOtherNetwork` | A link from another network's keychain | This link is for {network}. Open it on that site. | Este enlace es para {network}. Ábrelo en ese sitio. | هذا الرابط مخصص لـ {network}. افتحه على ذلك الموقع. |
| `eNewer` | A link format this page does not know | This link was made by a newer version of this page. Reload and open it again. | Este enlace se creó con una versión más nueva de esta página. Recarga y ábrelo de nuevo. | أُنشئ هذا الرابط بإصدار أحدث من هذه الصفحة. أعد التحميل وافتحه مرة أخرى. |
| `eNotStarted` | Kamui could not send it; the reason goes first | Your approvals are saved on this device. Try again before {time}. | Tus aprobaciones siguen guardadas en este dispositivo. Tienes hasta {time} para volver a intentarlo. | موافقاتك محفوظة على هذا الجهاز. حاول مرة أخرى قبل {time}. |
| `eWaitPastDeadline` | The same, when the wait is longer than the time left | Kamui can try again {when}, after these approvals end. Ask your guardians again then. | Kamui puede volver a intentarlo {when}, cuando estas aprobaciones ya hayan vencido. Pide de nuevo a tus guardianes entonces. | يستطيع Kamui المحاولة مرة أخرى {when}، بعد انتهاء هذه الموافقات. اطلب من أوصيائك من جديد عندئذ. |
| `eStorage` | The key could not be saved (nothing is shared yet) | This browser could not save the new key, so no request was made. Leave private browsing or free some space, then try again. | Este navegador no pudo guardar la clave nueva, así que no se creó ninguna solicitud. Sal de la navegación privada o libera espacio y vuelve a intentarlo. | لم يتمكن هذا المتصفح من حفظ المفتاح الجديد، لذا لم يُنشأ أي طلب. اخرج من التصفح الخاص أو حرّر بعض المساحة ثم حاول مرة أخرى. |
| `stopAsking` | Secondary button | Stop asking | Dejar de pedir | إيقاف الطلب |
| `stopQuestion` | Its confirmation | Stop asking? The new key and the approvals on this device are deleted, and the link you sent stops being useful. | ¿Dejar de pedir? Se borran la clave nueva y las aprobaciones de este dispositivo, y el enlace que enviaste deja de servir. | هل توقف الطلب؟ يُحذف المفتاح الجديد والموافقات من هذا الجهاز، ولا يعود الرابط الذي أرسلته مفيدًا. |
| `safariKeep` | In Safari, while the seven days run | Open this page again before {time}. Safari can delete the key if you do not visit it for seven days. | Tienes hasta {time} para volver a abrir esta página. Safari puede borrar la clave si pasas siete días sin visitarla. | افتح هذه الصفحة مرة أخرى قبل {time}. قد يحذف Safari المفتاح إذا لم تزرها لمدة سبعة أيام. |
| `waitStepApproved` | Waiting page, step 1 (done) | Your guardians approved | Tus guardianes aprobaron | وافق أوصياؤك |
| `waitStepWait` | Step 2 | Seven days of waiting, until {time} | Siete días de espera, hasta {time} | سبعة أيام انتظار، حتى {time} |
| `waitStepFinish` | Step 3 | Complete it here before {time} | Complétala aquí, tienes hasta {time} | أكملها هنا قبل {time} |
| `waitKeep` | Under the steps | The new key is only in this browser, so do not delete its data. An owner who still has access can cancel. | La clave nueva solo está en este navegador, así que no borres sus datos. Un propietario que aún tenga acceso puede cancelar. | المفتاح الجديد موجود في هذا المتصفح فقط، فلا تحذف بياناته. يستطيع أي مالك لا يزال لديه وصول أن يلغي الاستعادة. |
| `hintWait` | Over "Complete the recovery" while it is disabled | This button works when the wait ends. | Este botón se activa cuando termine la espera. | يعمل هذا الزر عند انتهاء الانتظار. |
| `hintAddress` | Over "Find the guardians" while the field is empty | Type or paste the address first. | Primero escribe o pega la dirección. | اكتب العنوان أو ألصقه أولًا. |
| `hintTick` | Over "Approve with" and "Add as a guardian" without the tick | Call, compare the code and tick the box. | Llama, compara el código y marca la casilla. | اتصل وطابق الرمز ثم ضع علامة في المربع. |
| `hintWallet` | Status while the wallet is open | Approve it in {wallet}. If you do not see it, open the wallet. | Apruébalo en {wallet}. Si no lo ves, abre la billetera. | وافق في {wallet}. إذا لم يظهر لك الطلب، فافتح المحفظة. |
| `hintRetry` | Over "Try again" while Kamui cannot pay | This button works {when}. | Este botón funciona {when}. | يعمل هذا الزر {when}. |
| `tryAgain` | Main button after a refusal | Try again | Volver a intentar | المحاولة مرة أخرى |
| `answerShared` | Status, once the share menu closes | Answer shared. When the person confirms they have it, you can close this page. | Respuesta compartida. Cuando la persona te confirme que la tiene, puedes cerrar esta página. | تمت مشاركة الإجابة. عندما يؤكد الشخص استلامها، يمكنك إغلاق هذه الصفحة. |
| `sendAgain` | The same button after that | Send it again | Enviarla de nuevo | إرسالها مرة أخرى |

<details><summary>Screens in Spanish</summary>

![recover es](recover-es.png)

![guardian es](guardian-es.png)

![invite es](invite-es.png)

![errors es](errors-es.png)

</details>

<details><summary>Screens in Arabic</summary>

![recover ar](recover-ar.png)

![guardian ar](guardian-ar.png)

![invite ar](invite-ar.png)

![errors ar](errors-ar.png)

</details>
