'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { useChat } from '@/hooks/useChat';
import { useFriends } from '@/hooks/useFriends';
import { useLocation } from '@/hooks/useLocation';
import type { Avatar, Tag } from '@/lib/types';
import { Banner } from './Banner';
import { ChatScreen } from './ChatScreen';
import { FriendsDrawer } from './FriendsDrawer';
import { Landing } from './Landing';
import { SignInModal, type SignInStep } from './SignInModal';
import { Toast, type ToastMessage } from './Toast';

export function SecretBlockApp() {
  const auth = useAuth();
  const chat = useChat(auth.getToken);
  const location = useLocation();
  const [tags, setTags] = useState<Tag[]>([]);
  const [avatar, setAvatar] = useState<Avatar>('default');
  const [toast, setToast] = useState<(ToastMessage & { id: number }) | null>(null);
  const [signInStep, setSignInStep] = useState<SignInStep | null>(null);
  const [facebookBusy, setFacebookBusy] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  /** Room in which a guest pressed Add Friend, to finish that after signing in. */
  const addAfterSignInRef = useRef<string | null>(null);

  const notify = useCallback((message: ToastMessage) => {
    setToast((previous) => ({ ...message, id: (previous?.id ?? 0) + 1 }));
  }, []);
  const dismissToast = useCallback(() => setToast(null), []);

  const { state } = chat;
  const friends = useFriends({
    socket: chat.socket,
    connected: state.connected,
    auth,
    expectFriend: chat.expectFriend,
    notify,
  });
  const { account, invite, sent, sendRequest, saveAvatar } = friends;
  const { status, roomId, withFriend } = state;
  const idle = status === 'idle';
  const chatting = status === 'chatting';

  // The saved avatar follows the account, unless only this device has one.
  const avatarRef = useRef(avatar);
  avatarRef.current = avatar;
  useEffect(() => {
    if (!account) return;
    if (account.avatar !== 'default') setAvatar(account.avatar);
    else if (avatarRef.current !== 'default') saveAvatar(avatarRef.current);
  }, [account, saveAvatar]);

  useEffect(() => {
    if (!account || !addAfterSignInRef.current) return;
    if (chatting && addAfterSignInRef.current === roomId) sendRequest(addAfterSignInRef.current);
    addAfterSignInRef.current = null;
  }, [account, chatting, roomId, sendRequest]);

  // The drawer belongs to the lobby, so it closes when a chat opens.
  useEffect(() => {
    if (!idle) setDrawerOpen(false);
  }, [idle]);

  // News from before a match means nothing inside it.
  useEffect(() => {
    if (roomId) dismissToast();
  }, [roomId, dismissToast]);

  // Nobody enters the queue without sharing a location first.
  const start = async () => {
    const position = await location.request();
    if (position) chat.findNeighbor(position, { tags, avatar });
  };
  const next = async () => {
    const position = await location.requestQuick();
    if (position) chat.findNeighbor(position, { tags, avatar });
    else chat.leave(); // back to the lobby, which explains the problem
  };
  const leave = () => {
    location.cancel();
    chat.leave();
  };

  const closeSignIn = useCallback(() => {
    addAfterSignInRef.current = null;
    setSignInStep(null);
  }, []);
  const signedIn = () => {
    setSignInStep(null);
    // In a chat, the friend request that led here says what happens next.
    if (idle) notify({ text: 'You’re signed in, and still anonymous.' });
  };
  const signInWithFacebook = async () => {
    setFacebookBusy(true);
    const result = await auth.signInWithFacebook();
    setFacebookBusy(false);
    if (result.ok) signedIn();
    else if (result.error) notify({ text: result.error });
  };
  const signOut = () => {
    setDrawerOpen(false);
    setAvatar('default');
    auth.signOut().catch(() => notify({ text: 'Couldn’t sign you out. Please try again.' }));
  };

  const addFriend = () => {
    if (!roomId) return;
    if (auth.uid) return sendRequest(roomId);
    addAfterSignInRef.current = roomId;
    setSignInStep('choose');
  };

  const inviteBanner = invite && (
    <Banner
      avatar={invite.avatar}
      title="A friend wants to chat"
      detail={chatting ? 'Joining ends your current chat.' : 'Just the two of you, in private.'}
      acceptLabel="Join"
      declineLabel="Not now"
      onAccept={() => {
        location.cancel();
        closeSignIn();
        friends.respondToInvite(invite.friendId, true);
      }}
      onDecline={() => friends.respondToInvite(invite.friendId, false)}
    />
  );
  const asked = chatting && friends.receivedIn === roomId && roomId !== null;
  const requestBanner = asked && (
    <Banner
      avatar={state.neighborAvatar}
      title="Your match wants to add you as a friend"
      detail={
        auth.uid
          ? 'You’ll both stay anonymous and can chat again later.'
          : 'Sign in to accept and keep chatting later. You’ll stay anonymous.'
      }
      acceptLabel={auth.uid ? 'Accept' : 'Sign in'}
      declineLabel="Decline"
      onAccept={() =>
        auth.uid ? friends.respondToRequest(roomId, true) : setSignInStep('choose')
      }
      onDecline={() => friends.respondToRequest(roomId, false)}
    />
  );

  return (
    <>
      <div inert={signInStep !== null || (drawerOpen && idle)}>
        {idle ? (
          <Landing
            online={state.online}
            connected={state.connected}
            blockedUntil={state.blockedUntil}
            tags={tags}
            onTagsChange={setTags}
            avatar={avatar}
            onAvatarChange={(choice) => {
              setAvatar(choice);
              if (account) saveAvatar(choice);
            }}
            locating={location.requesting}
            locationProblem={location.problem}
            onDismissProblem={location.cancel}
            onStart={start}
            signIn={
              auth.available
                ? {
                    busy: facebookBusy,
                    onFacebook: () => void signInWithFacebook(),
                    onPhone: () => setSignInStep('phone'),
                  }
                : null
            }
            signedIn={auth.uid !== null}
            friendsOnline={friends.friends.filter((friend) => friend.online).length}
            onOpenFriends={() => setDrawerOpen(true)}
          />
        ) : (
          <ChatScreen
            chat={chat}
            tags={tags}
            onNext={next}
            onLeave={leave}
            addFriend={
              auth.available && !withFriend
                ? { status: sent?.roomId === roomId && sent ? sent.status : 'none', onClick: addFriend }
                : null
            }
            banner={inviteBanner || requestBanner}
          />
        )}
      </div>

      {idle && inviteBanner && (
        <div className="pointer-events-none fixed inset-x-0 top-0 z-50 mx-auto max-w-md px-4 pt-[max(1rem,env(safe-area-inset-top))]">
          {inviteBanner}
        </div>
      )}
      {idle && drawerOpen && (
        <FriendsDrawer
          friends={friends.friends}
          waitingFor={friends.outgoing}
          onChat={friends.inviteFriend}
          onCancel={friends.cancelInvite}
          onRemove={friends.removeFriend}
          onSignOut={signOut}
          onClose={() => setDrawerOpen(false)}
        />
      )}
      {signInStep && (
        <SignInModal
          auth={auth}
          initialStep={signInStep}
          onSignedIn={signedIn}
          onClose={closeSignIn}
        />
      )}
      <Toast toast={toast} atBottom={idle || Boolean(inviteBanner || requestBanner)} onDismiss={dismissToast} />
    </>
  );
}
