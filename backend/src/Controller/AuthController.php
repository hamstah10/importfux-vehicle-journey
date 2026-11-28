<?php

declare(strict_types=1);

namespace App\Controller;

use App\Entity\User;
use Symfony\Bundle\SecurityBundle\Security;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Csrf\CsrfTokenManagerInterface;

final class AuthController
{
    /** Starts a session and returns the CSRF token required for every state-changing request (login included). */
    #[Route('/api/auth/session', name: 'api_auth_session', methods: ['GET'])]
    public function session(Security $security, CsrfTokenManagerInterface $csrf): JsonResponse
    {
        $user = $security->getUser();

        return new JsonResponse([
            'authenticated' => $user instanceof User,
            'username' => $user?->getUserIdentifier(),
            'csrfToken' => $csrf->getToken('api')->getValue(),
        ], 200, ['Cache-Control' => 'no-store']);
    }

    /** Handled by the json_login authenticator (see security.yaml). */
    #[Route('/api/auth/login', name: 'api_auth_login', methods: ['POST'])]
    public function login(): never
    {
        throw new \LogicException('Wird von der Firewall verarbeitet.');
    }

    /** Handled by the firewall logout listener (see LogoutSubscriber). */
    #[Route('/api/auth/logout', name: 'api_auth_logout', methods: ['POST'])]
    public function logout(): never
    {
        throw new \LogicException('Wird von der Firewall verarbeitet.');
    }
}
