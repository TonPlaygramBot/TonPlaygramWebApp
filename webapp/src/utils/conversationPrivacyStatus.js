/** User-facing readiness copy only; never authorizes sending or resets keys. */
export function conversationPrivacyStatus({
  authRequired, socialLoading, setupIssue, listError,
  selected, loading, context, conversationError
}) {
  const reason = context?.securityReason;
  const localMissing = reason === 'DEVICE_KEY_UNAVAILABLE' || setupIssue?.missingKey === true;
  const ownCode = localMissing ? 'Not available on this device'
    : authRequired || setupIssue ? 'Not available' : context?.ownFingerprint || 'Not available';
  const status = (title, detail, ready = false) => ({ title, detail, ready, ownCode });

  if (authRequired) return status('Sign in to check encryption', 'This device key has not been verified for your account.');
  if (reason === 'DEVICE_KEY_UNAVAILABLE') return status('Device key unavailable here', 'Sending messages is paused. Try the app or browser where you first enabled encryption.');
  if (!context && (socialLoading || (selected && loading))) return status('Checking encryption setup…', 'Sending is not enabled until the conversation is ready.');
  if (localMissing) return context?.canSend === true
    ? status('Device key status needs rechecking', 'The account setup warning has not cleared. Retry setup to confirm this device.')
    : status('Device key unavailable here', 'Try the original app or browser, or review device key options from a conversation.');
  if (reason === 'KEY_CHANGED') return status('Sending paused: verify the changed key', 'Compare your friend’s safety code using another trusted channel.');
  if (reason === 'KEYS_NOT_READY') return status('Your friend’s key is not ready', 'Ask your friend to open the Social Hub to complete encrypted messaging setup.');
  if (setupIssue || (!context && (listError || (selected && conversationError)))) return status('Encryption setup could not be confirmed', 'Retry setup or reopen the conversation before sending.');
  if (context?.canSend === true && context.security === 'encrypted' && !reason) return status('New messages are encrypted on your device', '', true);
  if (selected && (!context || loading)) return status('Checking encryption setup…', 'Sending is not enabled until the conversation is ready.');
  if (context) return status('Encryption readiness is not confirmed', 'Reopen the conversation to check its privacy setup.');
  return status('Open a conversation to check encryption', 'Sending readiness depends on your device key and the recipient’s key.');
}
