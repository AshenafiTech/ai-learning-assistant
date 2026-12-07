import { useQuery } from "@tanstack/react-query";
import prepService from "../../services/prepService";
import { queryKeys } from "../../lib/queryClient";

/** The exam prep tracks there are questions for. They only change with a deploy. */
export const usePrepTracks = ({ enabled = true } = {}) =>
  useQuery({
    queryKey: queryKeys.prepTracks,
    queryFn: prepService.listTracks,
    enabled,
    staleTime: 60 * 60 * 1000,
  });

/** The exit exam track for a department, or null while there isn't one. */
export const exitTrackFor = (tracks, department) =>
  (department && tracks?.find((t) => t.exam === "exit" && t.department === department)) || null;
