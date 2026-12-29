// A paid provider is deliberately not connected. Never load an advertising
// SDK until a publisher account, reward policy, signed receipt flow and the
// external asset policy have all been verified.
export default function PaidRewardedAdCard() {
  return <li className="lobby-tile w-full text-sm">Sponsored videos are not available yet.</li>;
}
