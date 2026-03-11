import { gql } from '@apollo/client';

export const REGISTER_MUTATION = gql`
  mutation Register($body: UserRegisterInput!) {
    register(body: $body) {
      message
      user {
        email
        firstName
        id
        lastName
      }
    }
  }
`;

export const LOGIN_MUTATION = gql`
  mutation Login_By_token($body: LoginUserDto!) {
    login_By_token(body: $body) {
      connectySession
      message
      token
      user {
        email
        firstName
        id
        lastName
      }
      ccUserId
    }
  }
`;
