/**
 * Name: Jorge Sanchez | UCID: jrs239 | Date: December 5, 2026
 * Course: IT302 Advanced Internet Applications | Section: 451
 * Assignment: Phase 5 C.U.D. Node.js Data using React.js Assignment
 * Email: jrs239@njit.edu
 */
import { ObjectId } from "mongodb";
import CommentsDAO from "./commentsDAO.js";

let organizationsCollection;

export default class OrganizationsDAO {
  static async getOrganization(id) {
    if (!organizationsCollection) throw new Error("Organizations DAO has not been initialized");
    const organization = await organizationsCollection.findOne({ _id: new ObjectId(id) });
    if (!organization) return null;
    return { ...organization, comments: await CommentsDAO.collection().find({ organizationId: organization.id }).sort({ LastModified: -1, _id: -1 }).toArray() };
  }

  static async organizationExists(organizationId) {
    if (!organizationsCollection) throw new Error("Organizations DAO has not been initialized");
    return Boolean(await organizationsCollection.findOne({ id: organizationId }, { projection: { _id: 1 } }));
  }

  static async injectDB(client, databaseName, collectionName) {
    const database = client.db(databaseName);
    const existing = await database.listCollections({ name: collectionName }, { nameOnly: true }).toArray();
    if (existing.length === 0) throw new Error("Configured collection does not exist");
    organizationsCollection = database.collection(collectionName);
  }

  static async getOrganizations({ filters = {}, itemsPerPage = 20, pageNumber = 0 } = {}) {
    if (!organizationsCollection) throw new Error("Organizations DAO has not been initialized");
    // Escape regex syntax so the filter is a literal, case-insensitive name search.
    const query = filters.login
      ? { login: { $regex: filters.login.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" } }
      : {};
    const [organizations, totalResults] = await Promise.all([
      organizationsCollection.find(query).sort({ id: 1, _id: 1 }).skip(itemsPerPage * pageNumber).limit(itemsPerPage).toArray(),
      organizationsCollection.countDocuments(query),
    ]);
    return { organizations, totalResults };
  }
}
