/* Hartopia account v2 helpers.
 * Additive compatibility layer: keeps Supabase Auth and existing user IDs.
 * This module intentionally does not replace HM_CONT until the migration and
 * the complete UI have been verified on a staging project.
 */
(function (w) {
  'use strict';
  if (w.HM_ACCOUNT_V2) return;

  var ACTIVITY = {
    signIn: 'signed_in',
    signOut: 'signed_out',
    passwordChanged: 'password_changed',
    emailChange: 'email_change_requested',
    profileUpdated: 'profile_updated'
  };

  function client() {
    if (!w.HM_CONT) return Promise.reject(new Error('Conturile nu sunt încărcate.'));
    return w.HM_CONT.load();
  }

  function record(sb, eventName, details) {
    var eventType = ACTIVITY[eventName];
    if (!eventType) return Promise.resolve();
    // Never send email addresses, passwords, access tokens, IPs or user-agent strings.
    return sb.rpc('log_account_activity', {
      p_event: eventType,
      p_details: details && typeof details === 'object' ? details : {}
    }).then(function (r) {
      if (r.error) throw r.error;
    });
  }

  var api = {
    activity: function (limit) {
      limit = Math.max(1, Math.min(50, Number(limit) || 20));
      return client().then(function (sb) {
        return sb.from('account_activity')
          .select('id,event_type,details,created_at')
          .order('created_at', { ascending: false })
          .limit(limit);
      }).then(function (r) {
        if (r.error) throw r.error;
        return r.data || [];
      });
    },
    changePassword: function (newPassword) {
      if (typeof newPassword !== 'string' || newPassword.length < 10) {
        return Promise.reject(new Error('Folosește o parolă de cel puțin 10 caractere.'));
      }
      return client().then(function (sb) {
        return sb.auth.updateUser({ password: newPassword }).then(function (r) {
          if (r.error) throw r.error;
          return record(sb, 'passwordChanged', {}).catch(function () {});
        });
      });
    },
    requestEmailChange: function (newEmail) {
      var email = String(newEmail || '').trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return Promise.reject(new Error('Adresa de email nu pare corectă.'));
      }
      return client().then(function (sb) {
        return sb.auth.updateUser({ email: email }).then(function (r) {
          if (r.error) throw r.error;
          return record(sb, 'emailChange', {}).catch(function () {});
        });
      });
    },
    updateSettings: function (settings) {
      if (!settings || typeof settings !== 'object' || Array.isArray(settings)) {
        return Promise.reject(new Error('Setări invalide.'));
      }
      return client().then(function (sb) {
        var user = w.HM_CONT.state().user;\n        if (!user) throw new Error('Trebuie să fii autentificat.');\n        return sb.from('account_settings').upsert({ user_id: user.id, settings: settings }, { onConflict: 'user_id' }).select('settings').single();
      }).then(function (r) {
        if (r.error) throw r.error;
        return r.data.settings;
      });
    },
    setAccountType: function (type) {
      if (type !== 'elev' && type !== 'profesor') {
        return Promise.reject(new Error('Tip de cont invalid.'));
      }
      return client().then(function (sb) {
        return sb.auth.updateUser({ data: { role: type } }).then(function (r) {
          if (r.error) throw r.error;
          return sb.from('profiles').update({ account_type: type }).eq('id', r.data.user.id);
        });
      }).then(function (r) {
        if (r.error) throw r.error;
        return type;
      });
    },
    signOutEverywhere: function () {
      return client().then(function (sb) {
        return record(sb, 'signOut', {}).catch(function () {}).then(function () {
          return sb.auth.signOut({ scope: 'global' });
        }).then(function (r) {
          if (r.error) throw r.error;
        });
      });
    },
    logIn: function () {
      return client().then(function (sb) { return record(sb, 'signIn', {}); });
    }
  };

  w.HM_ACCOUNT_V2 = Object.freeze(api);
})(window);
