import List "mo:core/List";
import Map "mo:core/Map";
import AccessControl "mo:caffeineai-authorization/access-control";
import MixinAuthorization "mo:caffeineai-authorization/MixinAuthorization";
import MixinObjectStorage "mo:caffeineai-object-storage/Mixin";
import AccountsLib "lib/accounts";
import AccountsMixin "mixins/accounts-api";
import Types "types/accounts";

actor {
  let accessControlState = AccessControl.initState();
  include MixinAuthorization(accessControlState);

  include MixinObjectStorage();

  let dormantAccounts = Map.empty<Text, Types.DormantAccount>();
  let followups = List.empty<Types.FollowupRecord>();
  let reactivations = List.empty<Types.OnlineReactivation>();
  let activated = List.empty<Types.AlreadyActivated>();
  let auditEntries = List.empty<Types.AuditEntry>();
  let staffUsers = List.empty<Types.StoredStaffUser>();
  let staffSessions = List.empty<Types.StaffSession>();

  let sequences = {
    var followup : Nat = 1;
    var reactivation : Nat = 1;
    var activated : Nat = 1;
    var staffUser : Nat = 1;
    var session : Nat = 1;
    var reference : Nat = 1;
    var auditEntry : Nat = 1;
  };

  do {
    AccountsLib.seedDormantAccounts(dormantAccounts, AccountsLib.sampleAccounts());

    let now = "0";
    staffUsers.add({
      id = "master-admin";
      username = "D@rmant";
      passwordHash = AccountsLib.defaultMasterAdminPasswordHash;
      isMasterAdmin = true;
      permissions = AccountsLib.fullPermissions();
      mustChangePassword = false;
      createdAt = now;
      updatedAt = now;
      active = true;
    });
  };

  include AccountsMixin(
    accessControlState,
    dormantAccounts,
    followups,
    reactivations,
    activated,
    auditEntries,
    staffUsers,
    staffSessions,
    sequences,
  );
};
