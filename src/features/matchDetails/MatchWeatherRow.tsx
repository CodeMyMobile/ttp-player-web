import { useEffect, useState } from "react";

import { getWeather } from "../../api/weather";
import { WeatherIcon } from "../../components/homeV3/WeatherIcon";
import { getStoredAuthToken } from "../../services/authToken";
import { matchWeatherLine, matchWeatherPlan, type MatchWeatherLine } from "./matchDetailsModel";
import "./MatchDetails.css";

/**
 * The match's forecast under its subtitle, from the same National Weather Service data and
 * icons as home's Up next: "{icon} 64° sunny · wind 5 mph". More than a week out it says when
 * the forecast will be there; no venue coordinates, or no forecast, and it isn't shown.
 */
export function MatchWeatherRow({ match }: { match: Record<string, unknown> }) {
  const plan = matchWeatherPlan(match);
  const key = plan.kind === "ask" ? `${plan.lat},${plan.lng},${plan.at}` : "";
  const [state, setState] = useState<{ key: string; line: MatchWeatherLine | null }>({ key: "", line: null });

  useEffect(() => {
    if (plan.kind !== "ask") return undefined;
    const controller = new AbortController();
    getWeather({ lat: plan.lat, lng: plan.lng, at: plan.at, token: getStoredAuthToken() ?? undefined, signal: controller.signal })
      .then((response) => setState({ key, line: matchWeatherLine(response?.forecast) }))
      .catch(() => {
        if (!controller.signal.aborted) setState({ key, line: null });
      });
    return () => controller.abort();
    // The key stands for the plan.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (plan.kind === "later") return <p className="match-weather match-weather--later">{plan.text}</p>;
  const line = state.key === key ? state.line : null;
  if (plan.kind !== "ask" || !line) return null;
  return (
    <p className="match-weather">
      <span className={`match-weather__wx${line.warm ? " match-weather__wx--warm" : ""}`}>
        {line.icon ? <WeatherIcon kind={line.icon} /> : null}
        {line.text}
      </span>
    </p>
  );
}
