import Array "mo:core/Array";
import Int "mo:core/Int";
import List "mo:core/List";
import Map "mo:core/Map";
import Nat "mo:core/Nat";
import Runtime "mo:core/Runtime";
import Text "mo:core/Text";
import Time "mo:core/Time";
import AccessControl "mo:caffeineai-authorization/access-control";
import Types "../types/accounts";
import AccountsLib "../lib/accounts";

mixin (
  accessControlState : AccessControl.AccessControlState,
  dormantAccounts : Map.Map<Text, Types.DormantAccount>,
  followups : List.List<Types.FollowupRecord>,
  reactivations : List.List<Types.OnlineReactivation>,
  activated : List.List<Types.AlreadyActivated>,
  auditEntries : List.List<Types.AuditEntry>,
  staffUsers : List.List<Types.StoredStaffUser>,
  staffSessions : List.List<Types.StaffSession>,
  sequences : {
    var followup : Nat;
    var reactivation : Nat;
    var activated : Nat;
    var staffUser : Nat;
    var session : Nat;
    var reference : Nat;
    var auditEntry : Nat;
  },
) {
  func nowIso() : Text {
    Time.now().toText()
  };

  func nextSequence(kind : Text) : Nat {
    switch (kind) {
      case ("followup") {
        let current = sequences.followup;
        sequences.followup += 1;
        current;
      };
      case ("reactivation") {
        let current = sequences.reactivation;
        sequences.reactivation += 1;
        current;
      };
      case ("activated") {
        let current = sequences.activated;
        sequences.activated += 1;
        current;
      };
      case ("staffUser") {
        let current = sequences.staffUser;
        sequences.staffUser += 1;
        current;
      };
      case ("session") {
        let current = sequences.session;
        sequences.session += 1;
        current;
      };
      case ("auditEntry") {
        let current = sequences.auditEntry;
        sequences.auditEntry += 1;
        current;
      };
      case (_) {
        let current = sequences.reference;
        sequences.reference += 1;
        current;
      };
    }
  };

  func nextReference(prefix : Text) : Text {
    prefix # "-" # nextSequence("reference").toText()
  };

  func newStaffUserId() : Text {
    "staff-" # nextSequence("staffUser").toText()
  };

  func newSessionToken(username : Text) : Text {
    "session-" # nextSequence("session").toText() # "-" # username # "-" # Int.abs(Time.now()).toText()
  };

  func staffUserMatchesToken(token : Text, user : Types.StoredStaffUser, session : Types.StaffSession) : Bool {
    session.token == token and session.userId == user.id and user.active
  };

  func currentStoredUsers() : [Types.StoredStaffUser] {
    staffUsers.toArray()
  };

  func currentSessions() : [Types.StaffSession] {
    staffSessions.toArray()
  };

  func replaceStoredUsers(items : [Types.StoredStaffUser]) : () {
    AccountsLib.replaceList(staffUsers, items);
  };

  func replaceSessions(items : [Types.StaffSession]) : () {
    AccountsLib.replaceList(staffSessions, items);
  };

  func replaceFollowups(items : [Types.FollowupRecord]) : () {
    AccountsLib.replaceList(followups, items);
  };

  func replaceReactivations(items : [Types.OnlineReactivation]) : () {
    AccountsLib.replaceList(reactivations, items);
  };

  func replaceActivated(items : [Types.AlreadyActivated]) : () {
    AccountsLib.replaceList(activated, items);
  };

  func currentAuditEntries() : [Types.AuditEntry] {
    auditEntries.toArray()
  };

  func replaceAuditEntries(items : [Types.AuditEntry]) : () {
    AccountsLib.replaceList(auditEntries, items);
  };

  func findStoredUserById(userId : Text) : ?Types.StoredStaffUser {
    currentStoredUsers().find(func(user : Types.StoredStaffUser) : Bool {
      user.id == userId and user.active
    })
  };

  func findStoredUserByUsername(username : Text) : ?Types.StoredStaffUser {
    let normalized = AccountsLib.normalizeUsername(username);
    currentStoredUsers().find(func(user : Types.StoredStaffUser) : Bool {
      user.active and AccountsLib.normalizeUsername(user.username) == normalized
    })
  };

  func sessionToUser(token : Text) : ?Types.StoredStaffUser {
    switch (currentSessions().find(func(session : Types.StaffSession) : Bool { session.token == token })) {
      case null null;
      case (?session) {
        currentStoredUsers().find(func(user : Types.StoredStaffUser) : Bool {
          staffUserMatchesToken(token, user, session)
        })
      };
    }
  };

  func touchSession(token : Text, user : Types.StoredStaffUser, now : Text) : Types.StaffSession {
    let sessions = currentSessions();
    let nextSessions = sessions.map(func(session : Types.StaffSession) : Types.StaffSession {
      if (session.token == token) {
        {
          token = session.token;
          userId = user.id;
          username = user.username;
          isMasterAdmin = user.isMasterAdmin;
          permissions = user.permissions;
          mustChangePassword = user.mustChangePassword;
          createdAt = session.createdAt;
          lastSeenAt = now;
        }
      } else {
        session
      }
    });
    replaceSessions(nextSessions);
    switch (nextSessions.find(func(session : Types.StaffSession) : Bool { session.token == token })) {
      case (?updated) updated;
      case null Runtime.trap("Session refresh failed.");
    }
  };

  func requireSession(token : Text) : (Types.StoredStaffUser, Types.StaffSession) {
    let now = nowIso();
    switch (sessionToUser(token)) {
      case null Runtime.trap("Unauthorized: Invalid or expired session.");
      case (?user) {
        let session = touchSession(token, user, now);
        (user, session)
      };
    }
  };

  func requireMasterSession(token : Text) : (Types.StoredStaffUser, Types.StaffSession) {
    let (user, session) = requireSession(token);
    if (not user.isMasterAdmin or not user.permissions.accessControl) {
      Runtime.trap("Unauthorized: Master admin access required.");
    };
    (user, session)
  };

  func ensureUniqueUsername(username : Text, excludeUserId : ?Text) {
    let normalized = AccountsLib.normalizeUsername(username);
    let excludedUserId = switch (excludeUserId) {
      case (?id) id;
      case null "";
    };
    let exists = currentStoredUsers().find(func(user : Types.StoredStaffUser) : Bool {
      user.active and user.id != excludedUserId and AccountsLib.normalizeUsername(user.username) == normalized
    });
    switch (exists) {
      case (?_) Runtime.trap("That username is already in use.");
      case null ();
    }
  };

  func ensurePasswordHashValid(passwordHash : Text) {
    if (passwordHash.size() < 32) {
      Runtime.trap("Password hash is invalid.");
    };
  };

  func ensureActiveDormantAccount(accountNumber : Text) : Types.DormantAccount {
    switch (dormantAccounts.get(accountNumber)) {
      case (?account) account;
      case null Runtime.trap("Account number not found in dormant accounts list.");
    }
  };

  func actorLabel(user : ?Types.StoredStaffUser, fallback : Text) : ?Text {
    switch (user) {
      case (?value) ?value.username;
      case null ?fallback;
    }
  };

  func archiveReasonText(reason : ?Text, fallback : Text) : ?Text {
    switch (reason) {
      case (?value) ?value;
      case null ?fallback;
    }
  };

  func restoreArchiveInfo() : Types.ArchiveInfo {
    AccountsLib.activeArchiveInfo()
  };

  func normalizeDetailValue(value : Text) : Text {
    if (value.size() == 0) "-" else value
  };

  func auditActorTypeForUser(user : Types.StoredStaffUser) : Types.AuditActorType {
    if (user.isMasterAdmin) {
      #masterAdmin
    } else {
      #staff
    }
  };

  func appendAuditEntry(
    actorType : Types.AuditActorType,
    actorName : Text,
    area : Text,
    action : Text,
    summary : Text,
    accountNumber : ?Text,
    accountName : ?Text,
    referenceId : ?Text,
    details : [(Text, Text)],
  ) : () {
    let nextEntry : Types.AuditEntry = {
      id = nextSequence("auditEntry");
      createdAt = nowIso();
      actorType;
      actorName;
      area;
      action;
      summary;
      accountNumber;
      accountName;
      referenceId;
      details;
    };
    auditEntries.add(nextEntry);
  };

  func logCustomerAudit(
    actorName : Text,
    area : Text,
    action : Text,
    summary : Text,
    accountNumber : ?Text,
    accountName : ?Text,
    referenceId : ?Text,
    details : [(Text, Text)],
  ) : () {
    appendAuditEntry(#customer, actorName, area, action, summary, accountNumber, accountName, referenceId, details);
  };

  func logStaffAudit(
    user : Types.StoredStaffUser,
    area : Text,
    action : Text,
    summary : Text,
    accountNumber : ?Text,
    accountName : ?Text,
    referenceId : ?Text,
    details : [(Text, Text)],
  ) : () {
    appendAuditEntry(auditActorTypeForUser(user), user.username, area, action, summary, accountNumber, accountName, referenceId, details);
  };

  public query func getPublicationAccounts() : async [Types.PublicationAccount] {
    AccountsLib.getPublicationAccounts(dormantAccounts)
  };

  public query func getDormantAccounts() : async [Types.DormantAccount] {
    AccountsLib.getDormantAccounts(dormantAccounts)
  };

  public query func verifyAccount(accountNumber : Text) : async Types.VerifyResult {
    AccountsLib.verifyAccount(dormantAccounts, accountNumber)
  };

  public shared func loginStaff(
    username : Text,
    passwordHash : Text,
  ) : async { #ok : Types.StaffAuthResponse; #err : Text } {
    ensurePasswordHashValid(passwordHash);
    switch (findStoredUserByUsername(username)) {
      case null { #err("Invalid username or password.") };
      case (?user) {
        if (user.passwordHash != passwordHash) {
          return #err("Invalid username or password.");
        };

        let now = nowIso();
        let token = newSessionToken(user.username);
        let nextSession : Types.StaffSession = {
          token;
          userId = user.id;
          username = user.username;
          isMasterAdmin = user.isMasterAdmin;
          permissions = user.permissions;
          mustChangePassword = user.mustChangePassword;
          createdAt = now;
          lastSeenAt = now;
        };

        let retained = currentSessions().filter(func(session : Types.StaffSession) : Bool {
          session.userId != user.id
        });
        replaceSessions(retained.concat([nextSession]));
        logStaffAudit(
          user,
          "staffAuth",
          "staff.login",
          user.username # " logged in to the staff portal.",
          null,
          null,
          null,
          [("mustChangePassword", if (user.mustChangePassword) "true" else "false")],
        );

        #ok({
          token;
          user = AccountsLib.toPublicStaffUser(user);
        })
      };
    }
  };

  public shared func logoutStaff(token : Text) : async { #ok : Text; #err : Text } {
    let maybeUser = sessionToUser(token);
    let retained = currentSessions().filter(func(session : Types.StaffSession) : Bool {
      session.token != token
    });
    replaceSessions(retained);
    switch (maybeUser) {
      case (?user) {
        logStaffAudit(
          user,
          "staffAuth",
          "staff.logout",
          user.username # " logged out of the staff portal.",
          null,
          null,
          null,
          [],
        );
      };
      case null ();
    };
    #ok("Logged out successfully.")
  };

  public query func getStaffSession(token : Text) : async ?Types.StaffAuthResponse {
    switch (sessionToUser(token)) {
      case null null;
      case (?user) {
        ?{
          token;
          user = AccountsLib.toPublicStaffUser(user);
        }
      };
    }
  };

  public query func getStaffUsers(token : Text) : async [Types.StaffUser] {
    ignore requireMasterSession(token);
    currentStoredUsers()
      .filter(func(user : Types.StoredStaffUser) : Bool { user.active })
      .map(AccountsLib.toPublicStaffUser)
  };

  public shared func createStaffUser(
    token : Text,
    username : Text,
    passwordHash : Text,
    permissions : Types.StaffPermissions,
  ) : async { #ok : Types.StaffUser; #err : Text } {
    let (actorUser, _) = requireMasterSession(token);
    ensurePasswordHashValid(passwordHash);
    ensureUniqueUsername(username, null);
    let cleanedPermissions = AccountsLib.sanitizeNonAdminPermissions(permissions);
    if (not AccountsLib.hasPortalAccess(cleanedPermissions)) {
      return #err("Select at least one portal area for the staff user.");
    };

    let now = nowIso();
    let nextUser : Types.StoredStaffUser = {
      id = newStaffUserId();
      username = username;
      passwordHash;
      isMasterAdmin = false;
      permissions = cleanedPermissions;
      mustChangePassword = true;
      createdAt = now;
      updatedAt = now;
      active = true;
    };

    replaceStoredUsers(currentStoredUsers().concat([nextUser]));
    logStaffAudit(
      actorUser,
      "accessControl",
      "staff_user.created",
      "Master admin created staff user " # username # ".",
      null,
      null,
      null,
      [
        ("username", username),
        ("followups", if (cleanedPermissions.followups) "true" else "false"),
        ("reactivations", if (cleanedPermissions.reactivations) "true" else "false"),
        ("activated", if (cleanedPermissions.activated) "true" else "false"),
      ],
    );
    #ok(AccountsLib.toPublicStaffUser(nextUser))
  };

  public shared func updateStaffUserAccess(
    token : Text,
    userId : Text,
    username : Text,
    permissions : Types.StaffPermissions,
  ) : async { #ok : Types.StaffUser; #err : Text } {
    let (actorUser, session) = requireMasterSession(token);
    let cleanedPermissions = AccountsLib.sanitizeNonAdminPermissions(permissions);
    if (not AccountsLib.hasPortalAccess(cleanedPermissions)) {
      return #err("Keep at least one staff portal area enabled.");
    };

    ensureUniqueUsername(username, ?userId);
    let users = currentStoredUsers();
    let found = users.find(func(user : Types.StoredStaffUser) : Bool {
      user.id == userId and user.active and not user.isMasterAdmin
    });
    switch (found) {
      case null { #err("That staff user could not be found.") };
      case (?target) {
        let now = nowIso();
        let updated = {
          id = target.id;
          username;
          passwordHash = target.passwordHash;
          isMasterAdmin = false;
          permissions = cleanedPermissions;
          mustChangePassword = target.mustChangePassword;
          createdAt = target.createdAt;
          updatedAt = now;
          active = true;
        };

        let nextUsers = users.map(func(user : Types.StoredStaffUser) : Types.StoredStaffUser {
          if (user.id == userId) updated else user
        });
        replaceStoredUsers(nextUsers);
        ignore session;
        logStaffAudit(
          actorUser,
          "accessControl",
          "staff_user.access_updated",
          "Master admin updated access for " # username # ".",
          null,
          null,
          null,
          [
            ("username", username),
            ("followups", if (cleanedPermissions.followups) "true" else "false"),
            ("reactivations", if (cleanedPermissions.reactivations) "true" else "false"),
            ("activated", if (cleanedPermissions.activated) "true" else "false"),
          ],
        );
        #ok(AccountsLib.toPublicStaffUser(updated))
      };
    }
  };

  public shared func resetStaffUserPassword(
    token : Text,
    userId : Text,
    newPasswordHash : Text,
  ) : async { #ok : Text; #err : Text } {
    let (actorUser, _) = requireMasterSession(token);
    ensurePasswordHashValid(newPasswordHash);
    let users = currentStoredUsers();
    let found = users.find(func(user : Types.StoredStaffUser) : Bool {
      user.id == userId and user.active and not user.isMasterAdmin
    });
    switch (found) {
      case null { #err("That staff user could not be found.") };
      case (?target) {
        let now = nowIso();
        let nextUsers = users.map(func(user : Types.StoredStaffUser) : Types.StoredStaffUser {
          if (user.id == target.id) {
            {
              id = user.id;
              username = user.username;
              passwordHash = newPasswordHash;
              isMasterAdmin = false;
              permissions = user.permissions;
              mustChangePassword = true;
              createdAt = user.createdAt;
              updatedAt = now;
              active = true;
            }
          } else {
            user
          }
        });
        replaceStoredUsers(nextUsers);
        logStaffAudit(
          actorUser,
          "accessControl",
          "staff_user.password_reset",
          "Master admin reset password for " # target.username # ".",
          null,
          null,
          null,
          [("username", target.username)],
        );
        #ok("Temporary password reset completed.")
      };
    }
  };

  public shared func deleteStaffUser(
    token : Text,
    userId : Text,
  ) : async { #ok : Text; #err : Text } {
    let (actorUser, _) = requireMasterSession(token);
    let users = currentStoredUsers();
    let found = users.find(func(user : Types.StoredStaffUser) : Bool {
      user.id == userId and user.active and not user.isMasterAdmin
    });
    switch (found) {
      case null { #err("That staff user could not be found.") };
      case (?target) {
        let now = nowIso();
        let nextUsers = users.map(func(user : Types.StoredStaffUser) : Types.StoredStaffUser {
          if (user.id == target.id) {
            {
              id = user.id;
              username = user.username;
              passwordHash = user.passwordHash;
              isMasterAdmin = user.isMasterAdmin;
              permissions = user.permissions;
              mustChangePassword = user.mustChangePassword;
              createdAt = user.createdAt;
              updatedAt = now;
              active = false;
            }
          } else {
            user
          }
        });
        replaceStoredUsers(nextUsers);
        let retainedSessions = currentSessions().filter(func(session : Types.StaffSession) : Bool {
          session.userId != userId
        });
        replaceSessions(retainedSessions);
        logStaffAudit(
          actorUser,
          "accessControl",
          "staff_user.deleted",
          "Master admin removed staff user " # target.username # ".",
          null,
          null,
          null,
          [("username", target.username)],
        );
        #ok("Staff user removed successfully.")
      };
    }
  };

  public shared func changeOwnPassword(
    token : Text,
    currentPasswordHash : Text,
    nextPasswordHash : Text,
  ) : async { #ok : Types.StaffAuthResponse; #err : Text } {
    let (user, session) = requireSession(token);
    ensurePasswordHashValid(nextPasswordHash);

    if (user.passwordHash != currentPasswordHash) {
      return #err("Current password is incorrect.");
    };
    if (user.passwordHash == nextPasswordHash) {
      return #err("Choose a different password from the current one.");
    };

    let now = nowIso();
    let updatedUser : Types.StoredStaffUser = {
      id = user.id;
      username = user.username;
      passwordHash = nextPasswordHash;
      isMasterAdmin = user.isMasterAdmin;
      permissions = user.permissions;
      mustChangePassword = false;
      createdAt = user.createdAt;
      updatedAt = now;
      active = true;
    };

    let nextUsers = currentStoredUsers().map(func(entry : Types.StoredStaffUser) : Types.StoredStaffUser {
      if (entry.id == user.id) updatedUser else entry
    });
    replaceStoredUsers(nextUsers);

    let refreshedSession : Types.StaffSession = {
      token = session.token;
      userId = updatedUser.id;
      username = updatedUser.username;
      isMasterAdmin = updatedUser.isMasterAdmin;
      permissions = updatedUser.permissions;
      mustChangePassword = false;
      createdAt = session.createdAt;
      lastSeenAt = now;
    };
    let nextSessions = currentSessions().map(func(entry : Types.StaffSession) : Types.StaffSession {
      if (entry.token == token) refreshedSession else entry
    });
    replaceSessions(nextSessions);
    logStaffAudit(
      user,
      "account",
      "staff.password_changed",
      user.username # " changed their staff password.",
      null,
      null,
      null,
      [],
    );

    #ok({
      token;
      user = AccountsLib.toPublicStaffUser(updatedUser);
    })
  };

  public shared func updateMasterCredentials(
    token : Text,
    currentUsername : Text,
    currentPasswordHash : Text,
    newUsername : Text,
    newPasswordHash : Text,
  ) : async { #ok : Types.StaffAuthResponse; #err : Text } {
    let (user, session) = requireMasterSession(token);
    ensurePasswordHashValid(newPasswordHash);

    if (
      AccountsLib.normalizeUsername(currentUsername) != AccountsLib.normalizeUsername(user.username) or
      user.passwordHash != currentPasswordHash
    ) {
      return #err("Current master admin credentials are incorrect.");
    };

    ensureUniqueUsername(newUsername, ?user.id);

    let now = nowIso();
    let updatedUser : Types.StoredStaffUser = {
      id = user.id;
      username = newUsername;
      passwordHash = newPasswordHash;
      isMasterAdmin = true;
      permissions = AccountsLib.fullPermissions();
      mustChangePassword = false;
      createdAt = user.createdAt;
      updatedAt = now;
      active = true;
    };

    let nextUsers = currentStoredUsers().map(func(entry : Types.StoredStaffUser) : Types.StoredStaffUser {
      if (entry.id == user.id) updatedUser else entry
    });
    replaceStoredUsers(nextUsers);

    let refreshedSession : Types.StaffSession = {
      token = session.token;
      userId = updatedUser.id;
      username = updatedUser.username;
      isMasterAdmin = true;
      permissions = updatedUser.permissions;
      mustChangePassword = false;
      createdAt = session.createdAt;
      lastSeenAt = now;
    };
    let nextSessions = currentSessions().map(func(entry : Types.StaffSession) : Types.StaffSession {
      if (entry.token == token) refreshedSession else entry
    });
    replaceSessions(nextSessions);
    logStaffAudit(
      user,
      "account",
      "master.credentials_updated",
      "Master admin updated master login credentials.",
      null,
      null,
      null,
      [
        ("previousUsername", user.username),
        ("newUsername", newUsername),
      ],
    );

    #ok({
      token;
      user = AccountsLib.toPublicStaffUser(updatedUser);
    })
  };

  public shared func restoreMasterAdminDefaults() : async { #ok : Text; #err : Text } {
    let users = currentStoredUsers();
    let now = nowIso();
    let nextUsers = users.map(func(user : Types.StoredStaffUser) : Types.StoredStaffUser {
      if (user.isMasterAdmin) {
        {
          id = user.id;
          username = "D@rmant";
          passwordHash = AccountsLib.defaultMasterAdminPasswordHash;
          isMasterAdmin = true;
          permissions = AccountsLib.fullPermissions();
          mustChangePassword = false;
          createdAt = user.createdAt;
          updatedAt = now;
          active = true;
        }
      } else {
        user
      }
    });
    replaceStoredUsers(nextUsers);
    replaceSessions([]);
    appendAuditEntry(
      #system,
      "System",
      "account",
      "master.credentials_restored",
      "Master admin credentials were restored to the default values.",
      null,
      null,
      null,
      [],
    );
    #ok("Master admin credentials restored.")
  };

  public shared func submitFollowup(
    submission : Types.FollowupSubmission
  ) : async { #ok : Types.SubmissionAck; #err : Text } {
    if (not AccountsLib.isValidPhone(submission.phoneNumber)) {
      return #err("Phone number must be exactly 10 digits.");
    };

    let account = ensureActiveDormantAccount(submission.accountNumber);
    let records = followups.toArray();
    let now = nowIso();
    let actorName = submission.createdBy;
    let existing = records.find(func(record : Types.FollowupRecord) : Bool {
      record.accountNumber == account.accountNumber and not record.archive.isArchived
    });

    switch (existing) {
      case (?record) {
        let updated : Types.FollowupRecord = {
          id = record.id;
          accountNumber = account.accountNumber;
          accountName = switch (submission.accountName) {
            case (?name) name;
            case null account.accountName;
          };
          phoneNumber = submission.phoneNumber;
          createdAt = record.createdAt;
          audit = AccountsLib.buildAudit(
            record.audit.referenceId,
            record.audit.createdBy,
            now,
            actorName,
            record.audit.editedCount + 1,
            record.audit.source,
          );
          archive = record.archive;
        };

        let nextRecords = records.map(func(entry : Types.FollowupRecord) : Types.FollowupRecord {
          if (entry.id == record.id) updated else entry
        });
        replaceFollowups(nextRecords);
        logCustomerAudit(
          switch (actorName) {
            case (?name) name;
            case null "Customer";
          },
          "followups",
          "followup.updated",
          "Customer updated follow-up details for " # account.accountName # ".",
          ?account.accountNumber,
          ?account.accountName,
          ?updated.audit.referenceId,
          [
            ("phoneNumber", submission.phoneNumber),
            ("source", submission.source),
            ("editedCount", Nat.toText(updated.audit.editedCount)),
          ],
        );
        #ok({
          message = "Follow-up details updated successfully.";
          referenceId = updated.audit.referenceId;
          edited = true;
        })
      };
      case null {
        let nextRecord : Types.FollowupRecord = {
          id = nextSequence("followup");
          accountNumber = account.accountNumber;
          accountName = switch (submission.accountName) {
            case (?name) name;
            case null account.accountName;
          };
          phoneNumber = submission.phoneNumber;
          createdAt = now;
          audit = AccountsLib.buildAudit(
            nextReference("BCB-FU"),
            actorName,
            now,
            actorName,
            0,
            submission.source,
          );
          archive = AccountsLib.activeArchiveInfo();
        };
        followups.add(nextRecord);
        logCustomerAudit(
          switch (actorName) {
            case (?name) name;
            case null "Customer";
          },
          "followups",
          "followup.created",
          "Customer submitted a follow-up request for " # nextRecord.accountName # ".",
          ?nextRecord.accountNumber,
          ?nextRecord.accountName,
          ?nextRecord.audit.referenceId,
          [
            ("phoneNumber", nextRecord.phoneNumber),
            ("source", submission.source),
          ],
        );
        #ok({
          message = "Follow-up submitted successfully.";
          referenceId = nextRecord.audit.referenceId;
          edited = false;
        })
      };
    }
  };

  public shared func submitOnlineReactivation(
    submission : Types.ReactivationSubmission
  ) : async { #ok : Types.SubmissionAck; #err : Text } {
    if (submission.fullName.size() == 0) {
      return #err("Full name is required.");
    };
    if (submission.accountNumber.size() == 0) {
      return #err("Account number is required.");
    };
    if (not AccountsLib.isValidPhone(submission.phoneNumber)) {
      return #err("Phone number must be exactly 10 digits.");
    };

    let account = ensureActiveDormantAccount(submission.accountNumber);

    if (submission.fullName.toLower() != account.accountName.toLower()) {
      return #err("The selected account name does not match this account number.");
    };

    let mimeChecks = [
      AccountsLib.isValidMimeType(submission.ghanaCardFrontMimeType),
      AccountsLib.isValidMimeType(submission.ghanaCardBackMimeType),
      AccountsLib.isValidMimeType(submission.ghanaCardSelfieMimeType),
    ];
    if (mimeChecks.find(func(valid : Bool) : Bool { not valid }) != null) {
      return #err("Only supported image file types can be submitted.");
    };

    let sizeChecks = [
      AccountsLib.isValidImageSize(submission.ghanaCardFrontSizeBytes),
      AccountsLib.isValidImageSize(submission.ghanaCardBackSizeBytes),
      AccountsLib.isValidImageSize(submission.ghanaCardSelfieSizeBytes),
    ];
    if (sizeChecks.find(func(valid : Bool) : Bool { not valid }) != null) {
      return #err("Each uploaded image must be between 1 byte and 5 MB.");
    };

    let dimensionChecks = [
      AccountsLib.isValidImageDimensions(submission.ghanaCardFrontWidth, submission.ghanaCardFrontHeight),
      AccountsLib.isValidImageDimensions(submission.ghanaCardBackWidth, submission.ghanaCardBackHeight),
      AccountsLib.isValidImageDimensions(submission.ghanaCardSelfieWidth, submission.ghanaCardSelfieHeight),
    ];
    if (dimensionChecks.find(func(valid : Bool) : Bool { not valid }) != null) {
      return #err("Each uploaded image must be at least 500 by 300 pixels.");
    };

    let now = nowIso();
    let actorName = submission.createdBy;

    let pendingRecords = reactivations.toArray();
    let existingPending = pendingRecords.find(func(record : Types.OnlineReactivation) : Bool {
      record.accountNumber == submission.accountNumber and not record.archive.isArchived and record.status == "pending"
    });

    switch (existingPending) {
      case (?record) {
        let updated : Types.OnlineReactivation = {
          id = record.id;
          fullName = submission.fullName;
          phoneNumber = submission.phoneNumber;
          accountNumber = submission.accountNumber;
          extraInfo = submission.extraInfo;
          ghanaCardFrontKey = submission.ghanaCardFrontKey;
          ghanaCardBackKey = submission.ghanaCardBackKey;
          ghanaCardSelfieKey = submission.ghanaCardSelfieKey;
          createdAt = record.createdAt;
          status = "pending";
          activatedAt = record.activatedAt;
          audit = AccountsLib.buildAudit(
            record.audit.referenceId,
            record.audit.createdBy,
            now,
            actorName,
            record.audit.editedCount + 1,
            record.audit.source,
          );
          archive = record.archive;
        };
        let nextRecords = pendingRecords.map(func(entry : Types.OnlineReactivation) : Types.OnlineReactivation {
          if (entry.id == record.id) updated else entry
        });
        replaceReactivations(nextRecords);
        logCustomerAudit(
          switch (actorName) {
            case (?name) name;
            case null submission.fullName;
          },
          "reactivations",
          "reactivation.updated",
          "Customer updated an online reactivation for " # submission.fullName # ".",
          ?submission.accountNumber,
          ?submission.fullName,
          ?updated.audit.referenceId,
          [
            ("phoneNumber", submission.phoneNumber),
            ("source", submission.source),
            ("editedCount", Nat.toText(updated.audit.editedCount)),
          ],
        );
        return #ok({
          message = "Reactivation updated successfully.";
          referenceId = updated.audit.referenceId;
          edited = true;
        });
      };
      case null ();
    };

    let activatedRecords = activated.toArray();
    let existingActivated = activatedRecords.find(func(record : Types.AlreadyActivated) : Bool {
      record.accountNumber == submission.accountNumber and not record.archive.isArchived
    });

    switch (existingActivated) {
      case (?record) {
        let updated : Types.AlreadyActivated = {
          id = record.id;
          fullName = submission.fullName;
          phoneNumber = submission.phoneNumber;
          accountNumber = submission.accountNumber;
          extraInfo = submission.extraInfo;
          ghanaCardFrontKey = submission.ghanaCardFrontKey;
          ghanaCardBackKey = submission.ghanaCardBackKey;
          ghanaCardSelfieKey = submission.ghanaCardSelfieKey;
          createdAt = record.createdAt;
          exportedAt = record.exportedAt;
          originReactivationId = record.originReactivationId;
          audit = AccountsLib.buildAudit(
            record.audit.referenceId,
            record.audit.createdBy,
            now,
            actorName,
            record.audit.editedCount + 1,
            record.audit.source,
          );
          archive = record.archive;
        };
        let nextRecords = activatedRecords.map(func(entry : Types.AlreadyActivated) : Types.AlreadyActivated {
          if (entry.id == record.id) updated else entry
        });
        replaceActivated(nextRecords);
        logCustomerAudit(
          switch (actorName) {
            case (?name) name;
            case null submission.fullName;
          },
          "activated",
          "activated.updated",
          "Customer updated an already-activated submission for " # submission.fullName # ".",
          ?submission.accountNumber,
          ?submission.fullName,
          ?updated.audit.referenceId,
          [
            ("phoneNumber", submission.phoneNumber),
            ("source", submission.source),
            ("editedCount", Nat.toText(updated.audit.editedCount)),
          ],
        );
        return #ok({
          message = "Activated reactivation updated successfully.";
          referenceId = updated.audit.referenceId;
          edited = true;
        });
      };
      case null ();
    };

    let nextRecord : Types.OnlineReactivation = {
      id = nextSequence("reactivation");
      fullName = submission.fullName;
      phoneNumber = submission.phoneNumber;
      accountNumber = submission.accountNumber;
      extraInfo = submission.extraInfo;
      ghanaCardFrontKey = submission.ghanaCardFrontKey;
      ghanaCardBackKey = submission.ghanaCardBackKey;
      ghanaCardSelfieKey = submission.ghanaCardSelfieKey;
      createdAt = now;
      status = "pending";
      activatedAt = null;
      audit = AccountsLib.buildAudit(
        nextReference("BCB-REQ"),
        actorName,
        now,
        actorName,
        0,
        submission.source,
      );
      archive = AccountsLib.activeArchiveInfo();
    };
    reactivations.add(nextRecord);
    logCustomerAudit(
      switch (actorName) {
        case (?name) name;
        case null submission.fullName;
      },
      "reactivations",
      "reactivation.created",
      "Customer submitted an online reactivation for " # submission.fullName # ".",
      ?submission.accountNumber,
      ?submission.fullName,
      ?nextRecord.audit.referenceId,
      [
        ("phoneNumber", submission.phoneNumber),
        ("source", submission.source),
      ],
    );
    #ok({
      message = "Reactivation submitted successfully.";
      referenceId = nextRecord.audit.referenceId;
      edited = false;
    })
  };

  public query func getFollowups(token : Text) : async [Types.FollowupRecord] {
    ignore requireSession(token);
    followups.toArray()
      .filter(func(record : Types.FollowupRecord) : Bool { not record.archive.isArchived })
      .reverse()
  };

  public query func getArchivedFollowups(token : Text) : async [Types.FollowupRecord] {
    ignore requireSession(token);
    followups.toArray()
      .filter(func(record : Types.FollowupRecord) : Bool { record.archive.isArchived })
      .reverse()
  };

  public query func getFollowupsData(token : Text) : async [Types.FollowupRecord] {
    ignore requireSession(token);
    followups.toArray()
      .filter(func(record : Types.FollowupRecord) : Bool { not record.archive.isArchived })
      .reverse()
  };

  public shared func deleteFollowups(
    token : Text,
    ids : [Nat],
  ) : async { #ok : Text; #err : Text } {
    let (user, _) = requireSession(token);
    let now = nowIso();
    let idSet = ids;
    let nextRecords = followups.toArray().map(func(record : Types.FollowupRecord) : Types.FollowupRecord {
      if (
        idSet.find(func(id : Nat) : Bool { id == record.id }) != null and
        not record.archive.isArchived
      ) {
        {
          id = record.id;
          accountNumber = record.accountNumber;
          accountName = record.accountName;
          phoneNumber = record.phoneNumber;
          createdAt = record.createdAt;
          audit = AccountsLib.buildAudit(
            record.audit.referenceId,
            record.audit.createdBy,
            now,
            ?user.username,
            record.audit.editedCount,
            record.audit.source,
          );
          archive = AccountsLib.archivedInfo(now, ?user.username, ?"Archived from follow-up queue");
        }
      } else {
        record
      }
    });
    replaceFollowups(nextRecords);
    logStaffAudit(
      user,
      "followups",
      "followups.archived",
      "Staff archived " # ids.size().toText() # " follow-up record(s).",
      null,
      null,
      null,
      [("count", ids.size().toText())],
    );
    #ok("Follow-up records archived successfully.")
  };

  public shared func clearFollowups(token : Text) : async { #ok : Text; #err : Text } {
    let (user, _) = requireSession(token);
    let now = nowIso();
    let nextRecords = followups.toArray().map(func(record : Types.FollowupRecord) : Types.FollowupRecord {
      if (record.archive.isArchived) {
        record
      } else {
        {
          id = record.id;
          accountNumber = record.accountNumber;
          accountName = record.accountName;
          phoneNumber = record.phoneNumber;
          createdAt = record.createdAt;
          audit = AccountsLib.buildAudit(
            record.audit.referenceId,
            record.audit.createdBy,
            now,
            ?user.username,
            record.audit.editedCount,
            record.audit.source,
          );
          archive = AccountsLib.archivedInfo(now, ?user.username, ?"Archived by clear-all action");
        }
      }
    });
    replaceFollowups(nextRecords);
    logStaffAudit(
      user,
      "followups",
      "followups.cleared",
      "Staff archived all follow-up records.",
      null,
      null,
      null,
      [],
    );
    #ok("All follow-up records archived.")
  };

  public shared func restoreFollowups(
    token : Text,
    ids : [Nat],
  ) : async { #ok : Text; #err : Text } {
    let (user, _) = requireSession(token);
    let now = nowIso();
    let nextRecords = followups.toArray().map(func(record : Types.FollowupRecord) : Types.FollowupRecord {
      if (
        ids.find(func(id : Nat) : Bool { id == record.id }) != null and
        record.archive.isArchived
      ) {
        {
          id = record.id;
          accountNumber = record.accountNumber;
          accountName = record.accountName;
          phoneNumber = record.phoneNumber;
          createdAt = record.createdAt;
          audit = AccountsLib.buildAudit(
            record.audit.referenceId,
            record.audit.createdBy,
            now,
            ?user.username,
            record.audit.editedCount,
            record.audit.source,
          );
          archive = restoreArchiveInfo();
        }
      } else {
        record
      }
    });
    replaceFollowups(nextRecords);
    logStaffAudit(
      user,
      "followups",
      "followups.restored",
      "Staff restored " # ids.size().toText() # " follow-up record(s).",
      null,
      null,
      null,
      [("count", ids.size().toText())],
    );
    #ok("Follow-up records restored successfully.")
  };

  public query func getPendingReactivations(token : Text) : async [Types.OnlineReactivation] {
    ignore requireSession(token);
    reactivations.toArray()
      .filter(func(record : Types.OnlineReactivation) : Bool {
        not record.archive.isArchived and record.status == "pending"
      })
      .reverse()
  };

  public query func getArchivedReactivations(token : Text) : async [Types.OnlineReactivation] {
    ignore requireSession(token);
    reactivations.toArray()
      .filter(func(record : Types.OnlineReactivation) : Bool {
        record.archive.isArchived
      })
      .reverse()
  };

  public query func getPendingReactivationsData(token : Text) : async [Types.OnlineReactivation] {
    ignore requireSession(token);
    reactivations.toArray()
      .filter(func(record : Types.OnlineReactivation) : Bool {
        not record.archive.isArchived and record.status == "pending"
      })
      .reverse()
  };

  public shared func exportReactivation(
    token : Text,
    id : Nat,
  ) : async { #ok : Types.AlreadyActivated; #err : Text } {
    let (user, _) = requireSession(token);
    let now = nowIso();
    let pendingRecords = reactivations.toArray();
    switch (pendingRecords.find(func(record : Types.OnlineReactivation) : Bool {
      record.id == id and not record.archive.isArchived and record.status == "pending"
    })) {
      case null { #err("Reactivation record not found.") };
      case (?record) {
        let archivedPending = pendingRecords.map(func(entry : Types.OnlineReactivation) : Types.OnlineReactivation {
          if (entry.id == record.id) {
            {
              id = entry.id;
              fullName = entry.fullName;
              phoneNumber = entry.phoneNumber;
              accountNumber = entry.accountNumber;
              extraInfo = entry.extraInfo;
              ghanaCardFrontKey = entry.ghanaCardFrontKey;
              ghanaCardBackKey = entry.ghanaCardBackKey;
              ghanaCardSelfieKey = entry.ghanaCardSelfieKey;
              createdAt = entry.createdAt;
              status = "exported";
              activatedAt = ?now;
              audit = AccountsLib.buildAudit(
                entry.audit.referenceId,
                entry.audit.createdBy,
                now,
                ?user.username,
                entry.audit.editedCount,
                entry.audit.source,
              );
              archive = AccountsLib.archivedInfo(now, ?user.username, ?"Exported to activated accounts");
            }
          } else {
            entry
          }
        });
        replaceReactivations(archivedPending);

        let activatedRecord : Types.AlreadyActivated = {
          id = nextSequence("activated");
          fullName = record.fullName;
          phoneNumber = record.phoneNumber;
          accountNumber = record.accountNumber;
          extraInfo = record.extraInfo;
          ghanaCardFrontKey = record.ghanaCardFrontKey;
          ghanaCardBackKey = record.ghanaCardBackKey;
          ghanaCardSelfieKey = record.ghanaCardSelfieKey;
          createdAt = record.createdAt;
          exportedAt = now;
          originReactivationId = record.id;
          audit = AccountsLib.buildAudit(
            record.audit.referenceId,
            record.audit.createdBy,
            now,
            ?user.username,
            record.audit.editedCount,
            "staffExport",
          );
          archive = AccountsLib.activeArchiveInfo();
        };
        activated.add(activatedRecord);
        logStaffAudit(
          user,
          "activated",
          "reactivation.exported",
          "Staff exported " # record.fullName # " to activated accounts.",
          ?record.accountNumber,
          ?record.fullName,
          ?activatedRecord.audit.referenceId,
          [
            ("reactivationId", Nat.toText(record.id)),
            ("activatedId", Nat.toText(activatedRecord.id)),
          ],
        );
        #ok(activatedRecord)
      };
    }
  };

  public shared func deleteReactivations(
    token : Text,
    ids : [Nat],
  ) : async { #ok : Text; #err : Text } {
    let (user, _) = requireSession(token);
    let now = nowIso();
    let idSet = ids;
    let nextRecords = reactivations.toArray().map(func(record : Types.OnlineReactivation) : Types.OnlineReactivation {
      if (
        idSet.find(func(id : Nat) : Bool { id == record.id }) != null and
        not record.archive.isArchived
      ) {
        {
          id = record.id;
          fullName = record.fullName;
          phoneNumber = record.phoneNumber;
          accountNumber = record.accountNumber;
          extraInfo = record.extraInfo;
          ghanaCardFrontKey = record.ghanaCardFrontKey;
          ghanaCardBackKey = record.ghanaCardBackKey;
          ghanaCardSelfieKey = record.ghanaCardSelfieKey;
          createdAt = record.createdAt;
          status = record.status;
          activatedAt = record.activatedAt;
          audit = AccountsLib.buildAudit(
            record.audit.referenceId,
            record.audit.createdBy,
            now,
            ?user.username,
            record.audit.editedCount,
            record.audit.source,
          );
          archive = AccountsLib.archivedInfo(now, ?user.username, ?"Archived from reactivation queue");
        }
      } else {
        record
      }
    });
    replaceReactivations(nextRecords);
    logStaffAudit(
      user,
      "reactivations",
      "reactivations.archived",
      "Staff archived " # ids.size().toText() # " reactivation record(s).",
      null,
      null,
      null,
      [("count", ids.size().toText())],
    );
    #ok("Reactivation requests archived successfully.")
  };

  public shared func clearReactivations(token : Text) : async { #ok : Text; #err : Text } {
    let (user, _) = requireSession(token);
    let now = nowIso();
    let nextRecords = reactivations.toArray().map(func(record : Types.OnlineReactivation) : Types.OnlineReactivation {
      if (record.archive.isArchived) {
        record
      } else {
        {
          id = record.id;
          fullName = record.fullName;
          phoneNumber = record.phoneNumber;
          accountNumber = record.accountNumber;
          extraInfo = record.extraInfo;
          ghanaCardFrontKey = record.ghanaCardFrontKey;
          ghanaCardBackKey = record.ghanaCardBackKey;
          ghanaCardSelfieKey = record.ghanaCardSelfieKey;
          createdAt = record.createdAt;
          status = record.status;
          activatedAt = record.activatedAt;
          audit = AccountsLib.buildAudit(
            record.audit.referenceId,
            record.audit.createdBy,
            now,
            ?user.username,
            record.audit.editedCount,
            record.audit.source,
          );
          archive = AccountsLib.archivedInfo(now, ?user.username, ?"Archived by clear-all action");
        }
      }
    });
    replaceReactivations(nextRecords);
    logStaffAudit(
      user,
      "reactivations",
      "reactivations.cleared",
      "Staff archived all reactivation requests.",
      null,
      null,
      null,
      [],
    );
    #ok("All reactivation requests archived.")
  };

  public shared func restoreReactivations(
    token : Text,
    ids : [Nat],
  ) : async { #ok : Text; #err : Text } {
    let (user, _) = requireSession(token);
    let now = nowIso();
    let nextRecords = reactivations.toArray().map(func(record : Types.OnlineReactivation) : Types.OnlineReactivation {
      if (
        ids.find(func(id : Nat) : Bool { id == record.id }) != null and
        record.archive.isArchived
      ) {
        {
          id = record.id;
          fullName = record.fullName;
          phoneNumber = record.phoneNumber;
          accountNumber = record.accountNumber;
          extraInfo = record.extraInfo;
          ghanaCardFrontKey = record.ghanaCardFrontKey;
          ghanaCardBackKey = record.ghanaCardBackKey;
          ghanaCardSelfieKey = record.ghanaCardSelfieKey;
          createdAt = record.createdAt;
          status = "pending";
          activatedAt = record.activatedAt;
          audit = AccountsLib.buildAudit(
            record.audit.referenceId,
            record.audit.createdBy,
            now,
            ?user.username,
            record.audit.editedCount,
            record.audit.source,
          );
          archive = restoreArchiveInfo();
        }
      } else {
        record
      }
    });
    replaceReactivations(nextRecords);
    logStaffAudit(
      user,
      "reactivations",
      "reactivations.restored",
      "Staff restored " # ids.size().toText() # " reactivation record(s).",
      null,
      null,
      null,
      [("count", ids.size().toText())],
    );
    #ok("Reactivation requests restored successfully.")
  };

  public query func getActivatedAccounts(
    token : Text,
    search : ?Text,
  ) : async [Types.AlreadyActivated] {
    ignore requireSession(token);
    let activeRecords = activated.toArray()
      .filter(func(record : Types.AlreadyActivated) : Bool { not record.archive.isArchived })
      .reverse();

    switch (search) {
      case null activeRecords;
      case (?searchText) {
        let lowered = searchText.toLower();
        activeRecords.filter(func(record : Types.AlreadyActivated) : Bool {
          record.fullName.toLower().contains(#text(lowered)) or
          record.accountNumber.toLower().contains(#text(lowered)) or
          record.phoneNumber.toLower().contains(#text(lowered)) or
          record.audit.referenceId.toLower().contains(#text(lowered))
        })
      };
    }
  };

  public query func getActivatedData(token : Text) : async [Types.AlreadyActivated] {
    ignore requireSession(token);
    activated.toArray()
      .filter(func(record : Types.AlreadyActivated) : Bool { not record.archive.isArchived })
      .reverse()
  };

  public query func getArchivedActivatedAccounts(token : Text) : async [Types.AlreadyActivated] {
    ignore requireSession(token);
    activated.toArray()
      .filter(func(record : Types.AlreadyActivated) : Bool { record.archive.isArchived })
      .reverse()
  };

  public shared func deleteActivatedAccounts(
    token : Text,
    ids : [Nat],
  ) : async { #ok : Text; #err : Text } {
    let (user, _) = requireSession(token);
    let now = nowIso();
    let idSet = ids;
    let nextRecords = activated.toArray().map(func(record : Types.AlreadyActivated) : Types.AlreadyActivated {
      if (
        idSet.find(func(id : Nat) : Bool { id == record.id }) != null and
        not record.archive.isArchived
      ) {
        {
          id = record.id;
          fullName = record.fullName;
          phoneNumber = record.phoneNumber;
          accountNumber = record.accountNumber;
          extraInfo = record.extraInfo;
          ghanaCardFrontKey = record.ghanaCardFrontKey;
          ghanaCardBackKey = record.ghanaCardBackKey;
          ghanaCardSelfieKey = record.ghanaCardSelfieKey;
          createdAt = record.createdAt;
          exportedAt = record.exportedAt;
          originReactivationId = record.originReactivationId;
          audit = AccountsLib.buildAudit(
            record.audit.referenceId,
            record.audit.createdBy,
            now,
            ?user.username,
            record.audit.editedCount,
            record.audit.source,
          );
          archive = AccountsLib.archivedInfo(now, ?user.username, ?"Archived from activated accounts");
        }
      } else {
        record
      }
    });
    replaceActivated(nextRecords);
    logStaffAudit(
      user,
      "activated",
      "activated.archived",
      "Staff archived " # ids.size().toText() # " activated record(s).",
      null,
      null,
      null,
      [("count", ids.size().toText())],
    );
    #ok("Activated records archived successfully.")
  };

  public shared func clearActivatedAccounts(token : Text) : async { #ok : Text; #err : Text } {
    let (user, _) = requireSession(token);
    let now = nowIso();
    let nextRecords = activated.toArray().map(func(record : Types.AlreadyActivated) : Types.AlreadyActivated {
      if (record.archive.isArchived) {
        record
      } else {
        {
          id = record.id;
          fullName = record.fullName;
          phoneNumber = record.phoneNumber;
          accountNumber = record.accountNumber;
          extraInfo = record.extraInfo;
          ghanaCardFrontKey = record.ghanaCardFrontKey;
          ghanaCardBackKey = record.ghanaCardBackKey;
          ghanaCardSelfieKey = record.ghanaCardSelfieKey;
          createdAt = record.createdAt;
          exportedAt = record.exportedAt;
          originReactivationId = record.originReactivationId;
          audit = AccountsLib.buildAudit(
            record.audit.referenceId,
            record.audit.createdBy,
            now,
            ?user.username,
            record.audit.editedCount,
            record.audit.source,
          );
          archive = AccountsLib.archivedInfo(now, ?user.username, ?"Archived by clear-all action");
        }
      }
    });
    replaceActivated(nextRecords);
    logStaffAudit(
      user,
      "activated",
      "activated.cleared",
      "Staff archived all activated records.",
      null,
      null,
      null,
      [],
    );
    #ok("All activated records archived.")
  };

  public shared func restoreActivatedAccounts(
    token : Text,
    ids : [Nat],
  ) : async { #ok : Text; #err : Text } {
    let (user, _) = requireSession(token);
    let now = nowIso();
    let nextRecords = activated.toArray().map(func(record : Types.AlreadyActivated) : Types.AlreadyActivated {
      if (
        ids.find(func(id : Nat) : Bool { id == record.id }) != null and
        record.archive.isArchived
      ) {
        {
          id = record.id;
          fullName = record.fullName;
          phoneNumber = record.phoneNumber;
          accountNumber = record.accountNumber;
          extraInfo = record.extraInfo;
          ghanaCardFrontKey = record.ghanaCardFrontKey;
          ghanaCardBackKey = record.ghanaCardBackKey;
          ghanaCardSelfieKey = record.ghanaCardSelfieKey;
          createdAt = record.createdAt;
          exportedAt = record.exportedAt;
          originReactivationId = record.originReactivationId;
          audit = AccountsLib.buildAudit(
            record.audit.referenceId,
            record.audit.createdBy,
            now,
            ?user.username,
            record.audit.editedCount,
            record.audit.source,
          );
          archive = restoreArchiveInfo();
        }
      } else {
        record
      }
    });
    replaceActivated(nextRecords);
    logStaffAudit(
      user,
      "activated",
      "activated.restored",
      "Staff restored " # ids.size().toText() # " activated record(s).",
      null,
      null,
      null,
      [("count", ids.size().toText())],
    );
    #ok("Activated records restored successfully.")
  };

  public shared func seedDormantAccounts(
    token : Text,
    accounts : [Types.DormantAccount]
  ) : async { #ok : Text; #err : Text } {
    let (user, _) = requireMasterSession(token);
    AccountsLib.seedDormantAccounts(dormantAccounts, accounts);
    logStaffAudit(
      user,
      "customerPortal",
      "dormant.seeded",
      "Master admin synced dormant accounts into the portal.",
      null,
      null,
      null,
      [("count", accounts.size().toText())],
    );
    #ok("Seeded " # accounts.size().toText() # " dormant account(s).")
  };

  public shared func replaceDormantAccounts(
    token : Text,
    accounts : [Types.DormantAccount]
  ) : async { #ok : Text; #err : Text } {
    let (user, _) = requireMasterSession(token);
    dormantAccounts.clear();
    AccountsLib.seedDormantAccounts(dormantAccounts, accounts);
    logStaffAudit(
      user,
      "customerPortal",
      "dormant.replaced",
      "Master admin replaced the dormant account dataset.",
      null,
      null,
      null,
      [("count", accounts.size().toText())],
    );
    #ok("Replaced dormant account dataset with " # accounts.size().toText() # " account(s).")
  };

  public query func getAuditEntries(
    token : Text,
    search : ?Text,
  ) : async [Types.AuditEntry] {
    ignore requireMasterSession(token);
    let entries = currentAuditEntries().reverse();
    switch (search) {
      case null entries;
      case (?searchText) {
        let lowered = searchText.toLower();
        entries.filter(func(entry : Types.AuditEntry) : Bool {
          entry.actorName.toLower().contains(#text(lowered)) or
          entry.area.toLower().contains(#text(lowered)) or
          entry.action.toLower().contains(#text(lowered)) or
          entry.summary.toLower().contains(#text(lowered)) or
          switch (entry.accountName) {
            case (?value) value.toLower().contains(#text(lowered));
            case null false;
          } or
          switch (entry.accountNumber) {
            case (?value) value.toLower().contains(#text(lowered));
            case null false;
          } or
          switch (entry.referenceId) {
            case (?value) value.toLower().contains(#text(lowered));
            case null false;
          } or
          entry.details.find(func((key, value) : (Text, Text)) : Bool {
            key.toLower().contains(#text(lowered)) or value.toLower().contains(#text(lowered))
          }) != null
        })
      };
    }
  };

  public shared func clearAuditEntries(token : Text) : async { #ok : Text; #err : Text } {
    ignore requireMasterSession(token);
    replaceAuditEntries([]);
    #ok("Audit log cleared.")
  };

};
