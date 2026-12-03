import { useQuery } from "@tanstack/react-query";
import { useAuth } from "../context/AuthContext";
import documentService from "../services/documentService";
import { queryKeys } from "../lib/queryClient";

const NONE = new Map();

/**
 * Library topics the signed-in user has already added, as a Map of topic slug → document id.
 * Reads the (shared, cached) documents list, so it costs no extra request on most pages.
 */
const useAddedTopics = () => {
  const { isAuthenticated } = useAuth();
  const { data } = useQuery({
    queryKey: queryKeys.documents,
    queryFn: documentService.getDocuments,
    enabled: isAuthenticated,
    select: (body) =>
      new Map((Array.isArray(body?.data) ? body.data : []).filter((doc) => doc.librarySlug).map((doc) => [doc.librarySlug, doc._id])),
  });
  return (isAuthenticated && data) || NONE;
};

export default useAddedTopics;
