import Array "mo:core/Array";
import Char "mo:core/Char";
import List "mo:core/List";
import Map "mo:core/Map";
import Text "mo:core/Text";
import Types "../types/accounts";

module {
  public let defaultMasterAdminPasswordHash =
    "15b2b09e38e25665d3e30d5a8db7c541442b572c47aaa8cf2316bee88b7fc39b";

  public func fullPermissions() : Types.StaffPermissions {
    {
      followups = true;
      reactivations = true;
      activated = true;
      accessControl = true;
    }
  };

  public func staffPermissions(
    followups : Bool,
    reactivations : Bool,
    activated : Bool,
    accessControl : Bool,
  ) : Types.StaffPermissions {
    {
      followups;
      reactivations;
      activated;
      accessControl;
    }
  };

  public func sanitizeNonAdminPermissions(
    permissions : Types.StaffPermissions
  ) : Types.StaffPermissions {
    {
      followups = permissions.followups;
      reactivations = permissions.reactivations;
      activated = permissions.activated;
      accessControl = false;
    }
  };

  public func hasPortalAccess(permissions : Types.StaffPermissions) : Bool {
    permissions.followups or permissions.reactivations or permissions.activated
  };

  public func normalizeUsername(username : Text) : Text {
    username.toLower()
  };

  public func isValidPhone(phoneNumber : Text) : Bool {
    if (phoneNumber.size() != 10) return false;
    phoneNumber.toArray().all(func(c : Char) : Bool {
      c >= '0' and c <= '9'
    })
  };

  public func isValidMimeType(mimeType : Text) : Bool {
    switch (mimeType) {
      case ("image/png") true;
      case ("image/jpeg") true;
      case ("image/jpg") true;
      case ("image/webp") true;
      case (_) false;
    }
  };

  public func isValidImageSize(sizeBytes : Nat) : Bool {
    sizeBytes > 0 and sizeBytes <= 5_242_880
  };

  public func isValidImageDimensions(width : Nat, height : Nat) : Bool {
    width >= 500 and height >= 300
  };

  public func buildAudit(
    referenceId : Text,
    createdBy : ?Text,
    updatedAt : Text,
    updatedBy : ?Text,
    editedCount : Nat,
    source : Text,
  ) : Types.RecordAudit {
    {
      referenceId;
      createdBy;
      updatedAt;
      updatedBy;
      editedCount;
      source;
    }
  };

  public func activeArchiveInfo() : Types.ArchiveInfo {
    {
      isArchived = false;
      archivedAt = null;
      archivedBy = null;
      archiveReason = null;
    }
  };

  public func archivedInfo(
    archivedAt : Text,
    archivedBy : ?Text,
    archiveReason : ?Text,
  ) : Types.ArchiveInfo {
    {
      isArchived = true;
      archivedAt = ?archivedAt;
      archivedBy;
      archiveReason;
    }
  };

  public func toPublicStaffUser(user : Types.StoredStaffUser) : Types.StaffUser {
    {
      id = user.id;
      username = user.username;
      isMasterAdmin = user.isMasterAdmin;
      permissions = user.permissions;
      mustChangePassword = user.mustChangePassword;
      createdAt = user.createdAt;
      updatedAt = user.updatedAt;
      active = user.active;
    }
  };

  public func replaceList<T>(list : List.List<T>, items : [T]) : () {
    list.clear();
    for (item in items.values()) {
      list.add(item);
    };
  };

  public func getPublicationAccounts(
    dormantAccounts : Map.Map<Text, Types.DormantAccount>
  ) : [Types.PublicationAccount] {
    let arr = dormantAccounts.toArray();
    let sorted = arr.sort(func((_, a), (_, b)) = Text.compare(a.accountName, b.accountName));
    sorted.map<(Text, Types.DormantAccount), Types.PublicationAccount>(
      func((_, d)) {
        {
          accountName = d.accountName;
          branch = d.branch;
          dateOfDormancy = d.dateOfDormancy;
        }
      }
    )
  };

  public func getDormantAccounts(
    dormantAccounts : Map.Map<Text, Types.DormantAccount>
  ) : [Types.DormantAccount] {
    let arr = dormantAccounts.toArray();
    let sorted = arr.sort(func((_, a), (_, b)) = Text.compare(a.accountName, b.accountName));
    sorted.map<(Text, Types.DormantAccount), Types.DormantAccount>(func((_, d)) { d })
  };

  public func verifyAccount(
    dormantAccounts : Map.Map<Text, Types.DormantAccount>,
    accountNumber : Text,
  ) : Types.VerifyResult {
    switch (dormantAccounts.get(accountNumber)) {
      case (?acct) {
        {
          found = true;
          accountNumber = ?acct.accountNumber;
          accountName = ?acct.accountName;
          message = "Account found.";
        }
      };
      case null {
        {
          found = false;
          accountNumber = null;
          accountName = null;
          message = "Account number not found in dormant accounts list.";
        }
      };
    }
  };

  public func seedDormantAccounts(
    dormantAccounts : Map.Map<Text, Types.DormantAccount>,
    accounts : [Types.DormantAccount],
  ) : () {
    for (acct in accounts.values()) {
      dormantAccounts.add(acct.accountNumber, acct);
    };
  };

  public func sampleAccounts() : [Types.DormantAccount] {
    [
      {
        accountNumber = "1001234567";
        accountName = "Kwame Mensah";
        branch = "Bawjiase";
        dateOfDormancy = "2020-03-15";
      },
      {
        accountNumber = "1002345678";
        accountName = "Abena Asante";
        branch = "Kasoa";
        dateOfDormancy = "2019-11-22";
      },
      {
        accountNumber = "1003456789";
        accountName = "Kojo Boateng";
        branch = "Winneba";
        dateOfDormancy = "2021-01-08";
      },
      {
        accountNumber = "1004567890";
        accountName = "Ama Darko";
        branch = "Accra Central";
        dateOfDormancy = "2020-07-30";
      },
      {
        accountNumber = "1005678901";
        accountName = "Kofi Acheampong";
        branch = "Bawjiase";
        dateOfDormancy = "2018-09-14";
      },
      {
        accountNumber = "1006789012";
        accountName = "Akosua Owusu";
        branch = "Kasoa";
        dateOfDormancy = "2021-05-19";
      },
      {
        accountNumber = "1007890123";
        accountName = "Yaw Antwi";
        branch = "Winneba";
        dateOfDormancy = "2019-02-28";
      },
      {
        accountNumber = "1008901234";
        accountName = "Adwoa Frimpong";
        branch = "Accra Central";
        dateOfDormancy = "2020-12-05";
      },
      {
        accountNumber = "1009012345";
        accountName = "Kwesi Tetteh";
        branch = "Bawjiase";
        dateOfDormancy = "2021-08-17";
      },
      {
        accountNumber = "1000123456";
        accountName = "Efua Amponsah";
        branch = "Kasoa";
        dateOfDormancy = "2018-06-03";
      },
      {
        accountNumber = "1001234568";
        accountName = "Nana Osei";
        branch = "Winneba";
        dateOfDormancy = "2020-04-21";
      },
      {
        accountNumber = "1002345679";
        accountName = "Akua Bonsu";
        branch = "Accra Central";
        dateOfDormancy = "2019-10-11";
      },
      {
        accountNumber = "1003456780";
        accountName = "Kwabena Appiah";
        branch = "Bawjiase";
        dateOfDormancy = "2021-03-09";
      },
      {
        accountNumber = "1004567891";
        accountName = "Esi Quaye";
        branch = "Kasoa";
        dateOfDormancy = "2020-01-26";
      },
      {
        accountNumber = "1005678902";
        accountName = "Fiifi Asiedu";
        branch = "Winneba";
        dateOfDormancy = "2019-07-14";
      },
    ]
  };
};
